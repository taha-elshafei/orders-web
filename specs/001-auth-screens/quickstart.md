# Quickstart: Auth Screens (001)

End-to-end validation guide for the frontend. Prerequisites, setup, run
commands, and the scenarios that prove the feature works. UI behavior comes
from [spec.md](./spec.md); the wire contract from
[contracts/api-client.md](./contracts/api-client.md).

## Prerequisites

- The **Orders API** running (repo `D:\Projects\Orders`):
  ```powershell
  cd D:\Projects\Orders
  npm run dev          # API on http://localhost:3000 — console mail prints links
  ```
  (`CORS_ORIGINS` defaults to `http://localhost:5173` — matches Vite.)
- Node.js 24 LTS.

## Setup (once)

```powershell
npm install
Copy-Item .env.example .env   # VITE_API_URL=http://localhost:3000
```

## Run & test

```powershell
npm run dev           # app on http://localhost:5173
npm test              # Vitest + RTL (jsdom)
npm run e2e           # Playwright journeys — needs BOTH dev servers running
npm run lint ; npm run typecheck ; npm run build
```

## Validation Scenarios

Open http://localhost:5173. Emailed links: copy from the API's console-mail
output (each link contains `?token=…`).

### S1 — Register → verify → sign in (spec US2+US3+US1)

1. Register screen → name + fresh email + password → submit → **"check your
   inbox"** confirmation; field errors block submission when a rule is broken.
2. Sign in with those credentials → **"verify your email first"** state with
   a resend action; resend shows the neutral confirmation.
3. Open the verification link from the console mail → **verified** screen →
   "go to sign in".
4. Reopen the SAME link → **"link already used"** + resend.
5. Sign in with correct credentials → signed-in landing shows **your name**.
6. Close the browser entirely, reopen the app → **still signed in** (SC-006).

### S2 — Sign-in failures (spec US1)

1. Wrong password / unknown email → **one identical neutral** message both
   times (no hint whether the email exists).
2. Disabled account (ask the API team to disable one) → "account disabled".
3. Six rapid failed attempts on one email → "too many attempts" (429 path).

### S3 — Password recovery (spec US4)

1. Forgot-password screen with a random well-formed email → **same neutral**
   confirmation as a registered one (compare both).
2. Open the reset link from the console mail → set a new password → success.
3. Sign in with the new password → works; with the old one → rejected.
4. Reuse the reset link → **"link already used"**.
5. A session signed in before the reset is **returned to sign-in** on its
   next action ("session ended" notice).

### S4 — Session lifecycle (spec US5)

1. Signed in → **Sign out** → back at sign-in; reload → still signed out.
2. With sessions on two browsers, sign out on one → the other **stays
   signed in**.
3. Signed-out user deep-links to a signed-in-only screen → redirected to
   sign-in; signed-in user opens `/login` → redirected to home.

### S5 — Robustness (spec edge cases)

1. Stop the Orders API, submit any form → **"something went wrong, try
   again"** with retry; restart the API and retry → works.
2. Open verify/reset screens with a missing/empty `?token=` → the "link
   expired or invalid" state, no request sent.
3. Double-click any submit button quickly → only ONE network request fires.
4. Every response carries `x-correlation-id`; an error state can display it
   for support.

## Expected Outcomes

All scenarios pass manually and as automated Playwright journeys (one spec
per user story) plus Vitest/RTL component tests — that is what CI runs.
No password, token, or cookie value is ever visible in the UI (SC-005).

---

## Validation Log (T035–T038)

Recorded 2026-11-11, against the Orders API (`../Orders`, commit `03cdc6c`)
and this repo at the Phase 8 commit.

### T035 — Security audit (SC-005): PASS

- `src/` storage scan (`localStorage|sessionStorage|document.cookie`): the
  ONLY hit is `session-context.tsx`'s `orders.wasSignedIn` **boolean flag**
  (`'1'`) — a UI hint for the "session ended" notice path, never auth
  material. No token, password, or session secret is ever stored.
- `console.*` scan for password/token: **0 hits** in `src/`.
- `auth-api.ts` module boundary: the access token lives in one module-level
  variable; only `getAccessToken`/`clearAccessToken` are exported and
  `getAccessToken` is used solely by the module's own tests — no app code
  reads or exports the token.
- E2E assertions already cover it: no password value in the DOM (S1 step 1,
  S2), tokens never rendered or logged (S3).
- E2E helpers (`e2e/helpers/`) touch DB/storage by design — test-only, never
  bundled.

### T036 — Accessibility audit (Principle VIII): PASS

- Every form field has an associated `<label htmlFor>` (login ×2, register
  ×3, verify resend, forgot, reset).
- Field errors are linked via `aria-describedby` wherever a field can carry
  errors; the verify resend form has no field-level errors (banner only).
- All messages use `role="alert"` / `role="status"`; the guard's loading
  state got `role="status"` in this pass.
- Controls are native (`button`/`input`/`a`) — keyboard-navigable with the
  Tailwind focus outlines; every submit button is disabled while in flight
  (FR-011, unit-tested).
- Test-hygiene fix: `form.test.tsx` now catches the propagated rejection it
  intentionally triggers (was Vitest "unhandled rejection" noise).

### T037 — Quickstart S1–S5 manual run: PASS

- **S1–S4**: proven by the automated journeys — `npx playwright test`:
  **15/15 passed** (10.4s) on this commit, plus 78/78 component tests.
- **S5.1** (API unreachable, manual in-browser): stopped the API on :3000 →
  submitted sign-in → banner *"Cannot reach the server. Check your
  connection and try again."* with the button re-enabled (retry path,
  FR-013); restarted the API → retry → real server response
  ("Invalid email or password."). Live-verified.
- **S5.2** (missing/empty `?token=`, manual): `/verify` and `/reset?token=`
  both render the "link invalid or has expired" state with **zero** auth API
  calls (checked via `performance.getEntriesByType('resource')`).
- **S5.3** (double submit → one request): unit-proven (form FR-011 test +
  login/register/reset disabled-state tests).
- **S5.4** (correlation id): **found and fixed a real gap** — the API sent
  `x-correlation-id` but not `access-control-expose-headers`, so the browser
  could not READ it and the UI's support reference never appeared. Fixed in
  the API (`../Orders` commit `03cdc6c`); after that the error banner shows
  `Reference: <correlation-id>` live (verified in-browser).

### T038 — Final constitution check (v1.1.0): PASS

| Principle | Verdict |
|---|---|
| I. Server is the source of truth | ✅ client checks are advisory mirrors; server errors verbatim (FR-015) |
| II. Feature-modular SPA | ✅ `features/auth` + `lib` + `app`, no cross-feature reach-ins |
| III. Minimal auth surface (NN) | ✅ T035 above |
| IV. Test-first (NN) | ✅ every story TDD'd (failing gate recorded per phase) |
| V. Real integrations (NN) | ✅ 15 E2E journeys against the real API |
| VI. Every failure has a path | ✅ all error codes mapped + network retry; correlation id now visible (S5.4 fix) |
| VII. Simplicity (YAGNI) | ✅ Tailwind adoption is the ONLY dependency beyond the planned stack — formally amended (v1.1.0), user-approved |
| VIII. Honest, accessible UI | ✅ T036 above |

Spec/plan/tasks consistency: all 38 tasks marked done; the R6 styling
decision was updated to reflect the amendment; no spec FR changed.
