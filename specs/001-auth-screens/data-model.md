# Data Model: Auth Screens (001)

**Client-side model only.** The persistent system of record lives in the
Orders API (see its `specs/002-user-authentication/data-model.md`); the SPA
holds NO persisted state — everything below is in-memory or screen-scoped.

## Entities (client view)

### Session (in-memory singleton in `session-context`)

The app's only cross-screen state: whether someone is signed in and who.

| Field | Type | Notes |
|---|---|---|
| status | `'loading' \| 'signed-out' \| 'signed-in'` | `loading` only during boot refresh attempt |
| user | `{ id: uuid, name, email, role: 'customer' \| 'admin', emailVerified: boolean } \| null` | public user shape from the API |
| notice | `{ kind: 'info' \| 'session-ended', message } \| null` | one-shot banner on the sign-in screen (e.g., after logout or expiry) |

The access token is a module-level variable inside the auth API client —
never in the context, never in storage (FR-004/FR-016).

**State transitions**:

```text
boot ──refresh(200)──▶ signed-in(user)
boot ──refresh(401/any failure)──▶ signed-out
signed-out ──login/register-verify──▶ signed-in(user)
signed-in  ──logout(204)──────────▶ signed-out (+ notice "you signed out")
signed-in  ──any call 401 SESSION_EXPIRED / AUTH_TOKEN_*──▶ signed-out (+ notice "session ended")
signed-in  ──reset-completed (server revoked sessions)────▶ signed-out (+ notice "password changed, sign in again")
```

### ApiError (parsed by `lib/api-error.ts`)

The typed shape of every failure, mirroring the API's uniform envelope.

| Field | Type | Notes |
|---|---|---|
| code | `string` | machine code, e.g. `AUTH_INVALID_CREDENTIALS` |
| message | `string` | server's human message (shown unless overridden) |
| details | `{ field, message }[]` | per-field server validation errors |
| correlationId | `string \| null` | from `x-correlation-id` response header (support tracing) |
| kind | `'api' \| 'network' \| 'rate-limited'` | network = fetch failure/timeout (FR-013); rate-limited = `AUTH_RATE_LIMITED` |

### ScreenState (per form screen)

Every form screen renders exactly one of: `idle | submitting | success | failed`
with `failed` carrying field errors and/or a banner. Drives FR-011 (disabled
buttons, no double submit) and FR-010 (every failure has a next action).

### OneTimeToken (navigation-scoped)

`?token=` query param consumed by verify/reset screens; never stored, never
logged. Missing/empty → the `expired or invalid` outcome without a request
(spec edge case).

## Error-code → UI mapping (the contract's behavioral half)

| Server code | Screen behavior |
|---|---|
| `VALIDATION_ERROR` | field-level messages from `details` |
| `AUTH_INVALID_CREDENTIALS` | neutral "credentials not accepted" banner (identical for unknown email / wrong password) |
| `AUTH_EMAIL_NOT_VERIFIED` | "verify your email first" state + resend action |
| `AUTH_ACCOUNT_DISABLED` | "account disabled" banner, stay signed out |
| `AUTH_RATE_LIMITED` | "too many attempts — try again later" (FR-012) |
| `AUTH_EMAIL_ALREADY_USED` (register) | "email already in use" + link to sign-in |
| `TOKEN_ALREADY_USED` | "link already used" + resend/request-new |
| `TOKEN_INVALID_OR_EXPIRED` | "link expired or invalid" + resend/request-new |
| `SESSION_EXPIRED` / `AUTH_TOKEN_EXPIRED` / `AUTH_TOKEN_INVALID` | global sign-out flow (R9) |
| `AUTH_TOKEN_REQUIRED` | treated as session-ended on protected calls |
| anything else / non-JSON / fetch failure | generic "something went wrong, try again" + retry (FR-013) |
