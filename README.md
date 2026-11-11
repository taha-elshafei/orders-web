# OrdersWeb — Auth Screens

React SPA frontend for the **Orders** platform (a Talabat-style food-ordering
system). This repository implements the platform's **authentication screens
only** (spec `001-auth-screens`): register, email verification, sign in,
forgot/reset password, sign out — talking to the existing
[Orders API](../Orders) with the refresh token transported in an **httpOnly
cookie**.

## What's inside

- **Stack**: React 19 + TypeScript (strict) + Vite + Tailwind v4 (see
  `specs/001-auth-screens/plan.md`)
- **Architecture**: modular SPA — `src/lib` (typed HTTP client + error
  envelope + form helper), `src/features/auth` (screens + session context +
  API client), `src/app` (routes + guards). Server-side validation is the
  source of truth; client checks are an advisory mirror only.
- **Security**: access token lives in tab memory only; refresh token in the
  API's httpOnly `orders_rt` cookie; zero auth material in JS storage, DOM,
  or logs (SC-005).
- **Session lifecycle**: silent cookie-only boot refresh; 401-triggered
  "session ended" flow through one global choke point (R9) — never a dead
  screen.

## Setup (once)

Prerequisites: Node.js 24 LTS, the Orders API repo cloned as a sibling
directory (`../Orders`) with its PostgreSQL database configured.

```powershell
npm install
Copy-Item .env.example .env   # VITE_API_URL=http://localhost:3000
```

## Run

Two terminals (the API and the SPA are separate processes):

```powershell
# terminal 1 — API (repo ../Orders): :3000, console mail prints emailed links
cd ..\Orders ; npm run dev

# terminal 2 — SPA: :5173
npm run dev
```

Open http://localhost:5173. Verification/reset links appear in the API's
console output (`mail.sent_via_console_transport` … `"link":"…?token=…"`).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server on :5173 (needs the API running) |
| `npm test` | Vitest + React Testing Library (jsdom, 11 suites) |
| `npm run e2e` | Playwright journeys — needs **both** dev servers running |
| `npm run lint` | ESLint (typescript-eslint, type-checked) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Production build to `dist/` |

## Tests

- **Component/unit**: tests colocated (`*.test.tsx`); HTTP stubbed at the
  `auth-api` module boundary.
- **E2E** (`e2e/`): one spec per user story against the REAL API —
  registration/verification/reset links are extracted from the API's
  console-mail log; controlled accounts are seeded directly into the dev DB
  (`e2e/helpers/seed.ts`).

## Spec & governance

- Feature spec, plan, tasks, and validation log:
  [`specs/001-auth-screens/`](specs/001-auth-screens/) — start at
  [spec.md](specs/001-auth-screens/spec.md), then
  [quickstart.md](specs/001-auth-screens/quickstart.md) (validation scenarios
  + audit records).
- Project constitution: [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
  (8 principles — the non-negotiables are minimal auth surface, test-first,
  and real-API E2E).
- CI: `.github/workflows/ci.yml` — lint/typecheck/build/unit on every push +
  PR, and an E2E job that boots the Orders API with a fresh PostgreSQL
  database.
