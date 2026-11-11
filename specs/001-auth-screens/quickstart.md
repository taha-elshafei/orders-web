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
