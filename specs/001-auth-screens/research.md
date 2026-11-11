# Research: Auth Screens (001)

**Feature**: specs/001-auth-screens | **Date**: 2026-11-11

All NEEDS CLARIFICATION items from the spec: **none** — the four architectural
decisions (separate repo, httpOnly cookie transport, Vite + React, auth-screens
scope) were settled with the user before specification. Research below resolves
the remaining implementation-level choices.

## R1. SPA stack

**Decision**: React 19 + TypeScript (strict) + Vite 7, a client-side SPA —
no meta-framework.

**Rationale**: User-approved decision recorded in the spec's Assumptions. The
API is a separate process; auth screens need no SEO/SSR; a plain SPA is the
smallest surface that satisfies every story. Matches the Orders backend's
TypeScript toolchain (shared team conventions: strict tsconfig, ESLint
type-checked).

**Alternatives considered**:
- *Next.js / Remix* — rejected: SSR adds a server to a frontend-only repo and
  complicates the cookie origin story; nothing here needs it.
- *Vue/Svelte/Solid* — rejected: team stack is React/TS (same as API).

## R2. Routing

**Decision**: React Router 7 (library mode — `react-router` package,
`BrowserRouter`), with two redirect guards: signed-out users are redirected
from signed-in-only routes to `/login`; signed-in users are redirected away
from auth screens to `/` (FR-009).

**Rationale**: The spec's navigation rules are path-based; React Router is the
industry default, needs no data APIs for this scope, and its guard pattern is
a ~20-line component.

**Alternatives considered**:
- *TanStack Router* — rejected: type-safety benefits don't justify a second
  routing mental model for 6 routes.
- *Custom hash router* — rejected: emailed links (`?token=…`) need clean query
  handling and real URLs.

## R3. Session & token handling

**Decision**: The access token lives ONLY in a module-level variable in the
tab's memory; the refresh token lives ONLY in the httpOnly `orders_rt` cookie
set by the API. On app boot the session context attempts a silent
`POST /api/auth/refresh` (cookie-only body) to decide signed-in vs signed-out
— no client persistence at all.

**Rationale**: Directly implements FR-004 + SC-005 (nothing JS-reachable) and
SC-006 (survives browser restart via the cookie). The API already sends
`SameSite=Strict; Path=/api/auth` cookies and accepts cookie-only refresh
(implemented in Orders commit `18fb259`).

**Alternatives considered**:
- *localStorage tokens* — rejected: XSS-stealable, violates FR-016/SC-005.
- *Cookie access token* — rejected: access tokens must not travel on every
  request automatically; also the API contract delivers it in the body.
- *Silent refresh via iframe/worker* — rejected: YAGNI; the API already
  rotates on refresh; a single in-memory token + 401-triggered refresh is
  enough for this scope.

## R4. State management

**Decision**: One small React context (`session-context.tsx`) holding
`status: 'loading' | 'signed-out' | 'signed-in'` plus the signed-in user's
public shape. No other global state.

**Rationale**: The only cross-screen state is "who is signed in". Five forms
are screen-local. A context avoids the dependency and keeps gate VII.

**Alternatives considered**: *Redux Toolkit / Zustand / Jotai* — rejected:
nothing in the spec needs global stores; revisit with the first feature that
does (e.g., cart).

## R5. Forms & client-side validation

**Decision**: A tiny in-repo form helper (`src/lib/form.ts`): controlled
values, submit-once lock, per-field error slots, and server-error mapping.
Client-side checks mirror ONLY the contract's field rules (required, email
shape, password minimum length + letter/digit) and are advisory; any server
validation failure replaces/augments them verbatim (FR-015).

**Rationale**: Five small forms don't justify a form library; the helper is
~60 lines, fully typed, and trivially testable — exactly gate VII.

**Alternatives considered**:
- *react-hook-form + zod* — rejected for now: two dependencies and a schema
  layer that risks drifting from the server contract (the server is the
  source of truth anyway).
- *No client checks at all* — rejected: FR-001/FR-008 promise field-level
  guidance before submission; pure round-trip validation would waste a
  network call per keystroke mistake.

## R6. Styling

**Decision**: **UPDATED (Phase 8, user-approved amendment)** — Tailwind v4 via
`@tailwindcss/vite` (CSS-first: design tokens in `@theme`, shared auth-screen
classes in one `@layer components` block in `global.css`). The original
plain-CSS + colocated-per-screen-files approach was replaced at the user's
request; the tokens keep the same names, the shared classes replace the
previously duplicated `.auth-*` rules, and the constitution's Styling
constraint was amended to 1.1.0.

**Rationale (original)**: Six functional screens; the spec's success criteria
are about clarity and task completion, not visual design. Tailwind was
deferred — it is now adopted because the user explicitly wants it; the
migration kept every `data-testid` and class name the tests rely on (78 unit
+ 15 E2E stayed green).

**Alternatives considered**: *Keep plain CSS* — viable but not what the user
wants; *MUI/Ant* — rejected: heavyweight and visually opinionated.

## R7. Testing strategy

**Decision**:
- *Component/unit*: Vitest + React Testing Library, tests colocated
  (`*.test.tsx`). HTTP is stubbed at the module boundary (stub `auth-api`
  functions), NOT at the network layer — no MSW.
- *E2E*: Playwright, one spec per user story, running against the REAL API
  (`D:\Projects\Orders` dev server) — registration uses the API's console
  mail transport to extract emailed links (same technique as the API's own
  quickstart validator).
- TDD gate per story: failing tests first (constitution III/IV).

**Rationale**: Component tests stay fast and behavior-focused; E2E against
the real API proves the actual cookie/CORS/error-envelope behavior — mocking
that would test nothing (gate IV). MSW would duplicate the API contract.

**Alternatives considered**: *MSW everywhere* — rejected: doubles contract
maintenance; *Playwright component testing instead of Vitest* — rejected:
slower inner loop for the 90% of checks that are jsdom-safe.

## R8. HTTP client details

**Decision**: `src/lib/http.ts` — a typed `fetch` wrapper:
- `credentials: 'include'` on every call (cookie flow),
- `VITE_API_URL` env (default `http://localhost:3000`) + path,
- JSON in/out, abortable timeout (10s) → network-failure state (FR-013),
- parses the uniform error envelope into a typed `ApiError { code, message,
  details[] }`,
- echoes `x-correlation-id` from responses into `ApiError` for support
  tracing (gate V).

**Rationale**: The API contract (Orders `specs/002-…/contracts/auth-api.md`)
is the single source of this shape; CORS for `http://localhost:5173` with
credentials is already implemented server-side.

**Alternatives considered**: *axios* — rejected: fetch is native and the
wrapper is ~80 lines; *React Query/SWR* — rejected: mutations with exact
error-code semantics don't fit cache libraries; revisit with catalog data.

## R9. Global session-expiry handling

**Decision**: The API client maps `401 SESSION_EXPIRED` /
`AUTH_TOKEN_EXPIRED` / `AUTH_TOKEN_INVALID` on any call to a single
"session ended" flow: clear in-memory token, set signed-out + notice, route
to `/login` (FR-014, US5 scenario 3).

**Rationale**: One choke point in the wrapper guarantees no dead screens;
screen-local handlers never need to re-implement it.

## R10. Dev workflow across the two repos

**Decision**: Two terminals — `npm run dev` in Orders (API, :3000, console
mail) and `npm run dev` in OrdersWeb (Vite, :5173). The API's
`CORS_ORIGINS=http://localhost:5173` default already matches. No Vite proxy.

**Rationale**: Direct cross-origin with credentials proves the CORS + cookie
work end-to-end in development, exactly as production will behave if the
domains differ; a proxy would hide real cookie behavior.

**Alternatives considered**: *Vite dev proxy* — rejected for now (hides
cross-origin cookie semantics); reconsider for production topology only.
