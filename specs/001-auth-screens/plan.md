# Implementation Plan: Auth Screens

**Branch**: `001-auth-screens` | **Date**: 2026-11-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-auth-screens/spec.md`

## Summary

Build the Orders platform's web frontend as a separate client-side SPA whose
first feature is the complete authentication journey: registration with
email-verification, sign-in with a persistent browser-managed session
(rotate-on-refresh, cookie transport), email verification screen, password
recovery (forgot + reset), and sign-out — talking to the existing Orders API
(`D:\Projects\Orders`, feature 002) which already provides every endpoint,
the uniform error envelope, cookie-based refresh transport, and CORS for this
app's origin.

Technical approach (from research): React + TypeScript + Vite SPA, React
Router for the signed-in/signed-out navigation rule, a small fetch-based API
client sending credentials so the httpOnly `orders_rt` cookie flows
automatically, the access token held in memory only, and a tiny session
context as the single source of "who is signed in". Validation is UX-only on
the client — the server stays the source of truth (FR-015); every server
error code maps to a specific screen state (FR-010).

## Technical Context

**Language/Version**: TypeScript 5.9 (strict) on Node.js 24 LTS (dev/build tooling)

**Primary Dependencies**: React 19, Vite 7 (build + dev server), React Router
7 (library mode); Vitest + React Testing Library (component tests) and
Playwright (E2E against the real API). No state-management library, no form
library, no UI framework (see research.md — minimal-dependency decision).

**Storage**: N/A — no client-side persistence of any auth material. The
refresh token lives ONLY in the API-set httpOnly cookie; the access token
lives only in memory for the tab's lifetime.

**Testing**: Vitest + React Testing Library (jsdom) for components/units,
Playwright for end-to-end journeys against the real API (`npm run dev` in
Orders + Vite dev server). TDD per story (constitution gate).

**Target Platform**: Modern evergreen desktop browsers (Chrome/Firefox/Edge
current − 1) at `http://localhost:5173` in development; mobile-responsive
layouts deferred.

**Project Type**: Single-page web application (frontend-only repository)

**Performance Goals**: First paint of any auth screen < 1s on localhost dev
server; every user action acknowledges within 100ms (disabled/progress state).

**Constraints**: The API at `http://localhost:3000` is a fixed dependency —
this repo never implements auth logic itself; all rules come from server
responses. No secrets, tokens, or passwords in JS-reachable storage or logs
(SC-005).

**Scale/Scope**: 6 screens (register, verify, login, forgot, reset,
signed-in landing) + session lifecycle + error/rate-limit/network states.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

> NOTE: Verified against `.specify/memory/constitution.md` v1.0.0 (ratified
> 2026-11-11, adapted from the sibling Orders API constitution).

| Gate | Status | Notes |
|---|---|---|
| I. Server is source of truth — client validation is guidance only; server field errors surface verbatim | ✅ PASS | Principle I; codified as FR-015; error-code mapping table in contracts/ |
| II. Feature-modular SPA — `src/features/<name>` owns internals; shared machinery in `src/lib` + `src/app`; no cross-feature internal imports | ✅ PASS | Single feature (auth) v1; layout enforces it |
| III. Minimal auth surface — no auth material in JS storage/logs; cookie transport only; access token memory-only | ✅ PASS | Principle III (NON-NEGOTIABLE); FR-004/FR-016/SC-005 |
| IV. Test-first (TDD) — failing tests before implementation per story | ✅ PASS | Principle IV (NON-NEGOTIABLE); Vitest/RTL per component + Playwright journeys |
| V. Real integrations — E2E against the REAL Orders API, no mocked auth server at boundaries | ✅ PASS | Principle V (NON-NEGOTIABLE); jsdom tests stub at module boundary only |
| VI. Every failure has a path — one choke point, human-readable states, correlation ids surfaced | ✅ PASS | Principle VI; FR-010 + R9 session-expiry choke point |
| VII. Simplicity (YAGNI) — minimal dependencies, no speculative abstraction | ✅ PASS | Principle VII; no state lib / form lib / UI framework (research.md) |
| VIII. Honest, accessible UI — in-flight states, no double submit, keyboard-navigable, labeled fields | ✅ PASS | Principle VIII; FR-011 + screen states in data-model.md |

**Post-design re-check**: No violations introduced. `data-model.md` and
`contracts/` keep the client stateless (session state derived from server
responses; no persistence), preserving gates I, III, and VII.

## Project Structure

### Documentation (this feature)

```text
specs/001-auth-screens/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── main.tsx                 # bootstrap: router + providers
├── app/
│   ├── routes.tsx           # route table + signed-in/signed-out guards (FR-009)
│   └── app-shell.tsx        # layout: minimal chrome around screens
├── lib/
│   ├── http.ts              # fetch wrapper: JSON, credentials, timeouts, correlation id
│   ├── api-error.ts         # error-envelope parsing + typed ApiError (code/details)
│   └── form.ts              # tiny form helper: values, submit-once, server field errors
├── features/
│   └── auth/
│       ├── api/
│       │   └── auth-api.ts  # the 8 API calls (register/verify/resend/login/refresh/logout/forgot/reset)
│       ├── session/
│       │   ├── session-context.tsx  # signed-in state provider (bootstraps via refresh)
│       │   └── session-guard.tsx    # redirect helpers for FR-009
│       └── screens/
│           ├── register-screen.tsx
│           ├── verify-screen.tsx      # consumes ?token= (3 outcomes + resend)
│           ├── login-screen.tsx       # + "verify first" state (resend) + forgot entry
│           ├── forgot-screen.tsx      # neutral always-sent confirmation
│           ├── reset-screen.tsx       # consumes ?token= + new password
│           └── home-screen.tsx        # minimal signed-in landing (name + sign out)
tests/                          # colocated *.test.tsx next to sources (Vitest/RTL)
e2e/                            # Playwright journeys (one per user story)
├── register-verify-login.spec.ts
├── login-failures.spec.ts
├── password-recovery.spec.ts
└── session-lifecycle.spec.ts
```

**Structure Decision**: Single SPA project (frontend-only repository). Auth
is the first feature under `src/features/`; later features (catalog, orders)
will add sibling folders without touching auth internals. Shared, feature-
agnostic machinery (`http`, `api-error`, `form`, routing, shell) lives in
`src/lib` / `src/app`, mirroring the Orders API's `lib/` vs module separation.

## Complexity Tracking

> No constitution violations — table intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| (none) | — | — |
