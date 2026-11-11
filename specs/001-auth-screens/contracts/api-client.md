# API Client Contract: Auth Screens (001)

The single interface between the SPA and the Orders API. Source of the
endpoints/shapes/codes: Orders repo `specs/002-user-authentication/contracts/
auth-api.md` (commit `18fb259`). This document freezes how the CLIENT calls
them; behavioral outcomes live in `../data-model.md`.

## General rules

- **Base URL**: `VITE_API_URL` (default `http://localhost:3000`). All paths
  below are appended to it.
- **Content**: JSON requests/responses unless noted.
- **Credentials**: every call uses `credentials: 'include'` so the API-set
  httpOnly `orders_rt` cookie (`SameSite=Strict; Path=/api/auth`) flows
  automatically. The client NEVER reads, writes, or stores that cookie.
- **Access token**: after login/refresh, kept in memory only and sent as
  `Authorization: Bearer <token>` where noted.
- **Timeout**: 10s abort → network failure state (FR-013).
- **Correlation**: response header `x-correlation-id` is captured into
  `ApiError` for support tracing (gate V).
- **Errors**: non-2xx responses carry the uniform envelope
  `{ "error": { "code", "message", "details": [{ field, message }] } }`,
  parsed into `ApiError` (see data-model.md mapping table).

## Endpoints (client calls)

| # | Call | Method & path | Body | Auth | Success | On success the client… |
|---|---|---|---|---|---|---|
| 1 | register | POST `/api/auth/register` | `{ name, email, password }` | — | 201 `{ user }` | shows "check your inbox" success state |
| 2 | verifyEmail | POST `/api/auth/verify-email` | `{ token }` | — | 200 `{ verified: true }` | shows verified → go sign in |
| 3 | resendVerification | POST `/api/auth/resend-verification` | `{ email }` | — | 202 `{ sent: true }` | shows neutral "link sent" (always) |
| 4 | login | POST `/api/auth/login` | `{ email, password }` | — | 200 `{ user, accessToken, refreshToken }` | stores accessToken in memory, session → signed-in; **ignores** `refreshToken` (cookie holds it) |
| 5 | refresh | POST `/api/auth/refresh` | `{}` **or none** (cookie-only) | cookie | 200 `{ accessToken, refreshToken }` | stores accessToken; used at boot and on 401s |
| 6 | logout | POST `/api/auth/logout` | `{}` | Bearer | 204 (empty) | clears in-memory token, session → signed-out; **ignores** the clear-cookie (API sets it) |
| 7 | forgotPassword | POST `/api/auth/forgot-password` | `{ email }` | — | 202 `{ sent: true }` | shows neutral "if it exists, link sent" (always) |
| 8 | resetPassword | POST `/api/auth/reset-password` | `{ token, password }` | — | 200 `{ reset: true }` | success → sign-in with notice; all sessions revoked server-side |

## Session-expiry choke point (R9)

Any call that fails with `401 SESSION_EXPIRED`, `AUTH_TOKEN_EXPIRED`,
`AUTH_TOKEN_INVALID`, or `AUTH_TOKEN_REQUIRED` (on protected calls):
1. clear the in-memory access token,
2. session context → `signed-out` with the "session ended" notice,
3. router redirects to `/login`.

Screen-local error handlers never special-case these codes.

## Error codes the screens must handle distinctly

`AUTH_INVALID_CREDENTIALS`, `AUTH_EMAIL_NOT_VERIFIED`,
`AUTH_ACCOUNT_DISABLED`, `AUTH_RATE_LIMITED`, `AUTH_EMAIL_ALREADY_USED`,
`VALIDATION_ERROR`, `TOKEN_ALREADY_USED`, `TOKEN_INVALID_OR_EXPIRED`,
`SESSION_EXPIRED` (+ the two AUTH_TOKEN_* variants) — full behavioral mapping
in `../data-model.md`. Unknown codes fall back to the generic retry state.

## Out of scope for this feature

Nothing else is called in v1 **except** `GET /api/users/me` after a
successful boot refresh: the API's refresh response carries the new token
pair but NOT the user, so the session context needs one `me()` call to
restore who is signed in (see data-model.md boot transition). This is the
additive change the original contract note anticipated — it affects
`auth-api.ts` only.
