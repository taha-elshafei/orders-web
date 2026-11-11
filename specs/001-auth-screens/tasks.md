---
description: "Task list for Auth Screens (001) implementation"
---

# Tasks: Auth Screens (001)

**Input**: Design documents from `/specs/001-auth-screens/`

**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅,
contracts/api-client.md ✅, quickstart.md ✅, constitution v1.0.0 ✅

**Tests**: INCLUDED — constitution Principle IV makes Test-First
NON-NEGOTIABLE: every story's tests are written and FAILING before its
implementation. Component tests = Vitest + RTL (jsdom, stub at the
auth-api module boundary); E2E = Playwright against the REAL Orders API
(Principle V).

**Organization**: Tasks grouped by user story; each story is an
independently testable increment. UI behavior + error-code mapping come from
`data-model.md`; wire details from `contracts/api-client.md`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Include exact file paths in descriptions

## Path Conventions

Single SPA project (per plan.md): `src/` at repository root, tests colocated
(`*.test.tsx`), E2E in `e2e/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and toolchain per plan.md Technical Context

- [x] T001 Scaffold the Vite + React + TypeScript app: `package.json`,
      `vite.config.ts`, `tsconfig.json` (strict per constitution), `index.html`,
      placeholder `src/main.tsx` — deps: react, react-dom, react-router;
      dev-deps: vite, @vitejs/plugin-react, typescript
- [x] T002 [P] Configure ESLint flat config (typescript-eslint, type-checked)
      + npm scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `e2e`
- [x] T003 [P] Configure Vitest: `vitest.config.ts` (jsdom environment,
      globals, setup file) + dev-deps vitest, jsdom,
      @testing-library/react, @testing-library/user-event,
      @testing-library/jest-dom
- [x] T004 [P] Configure Playwright: `playwright.config.ts` (chromium,
      `http://localhost:5173`), `e2e/` directory, dev-deps @playwright/test —
      config documents that E2E needs BOTH dev servers (Orders API :3000 +
      Vite :5173) per quickstart.md
- [x] T005 [P] Create `src/styles/global.css` (design tokens as CSS custom
      properties + minimal reset), `.env.example` (`VITE_API_URL=http://localhost:3000`),
      `.gitignore` (node_modules, dist, .env, test-results, playwright-report)
- [x] T006 [P] Create `scripts/mark-tasks.ts` (tsx): marks task IDs done in
      `specs/001-auth-screens/tasks.md` (`npx tsx scripts/mark-tasks.ts T001 …`)

**Checkpoint**: `npm run dev` boots a placeholder page; lint/typecheck/test/e2e
scripts all exist and pass on the empty app.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared machinery every story depends on — lib, auth-api client,
session context, router + guards (per plan.md Project Structure)

**⚠ CRITICAL**: No user story work can begin until this phase is complete

- [x] T007 [P] Implement `src/lib/api-error.ts` per data-model.md: `ApiError`
      { code, message, details[{field,message}], correlationId, kind:
      'api'|'network'|'rate-limited' } + envelope parser (non-JSON / no
      envelope → generic api error) — with colocated unit test
      `src/lib/api-error.test.ts` written FIRST and failing
- [x] T008 [P] Implement `src/lib/http.ts` per contracts/api-client.md general
      rules: typed fetch wrapper — base URL from `import.meta.env.VITE_API_URL`,
      `credentials: 'include'` on EVERY call, 10s AbortController timeout →
      network-failure kind, JSON in/out, `x-correlation-id` captured into
      ApiError, pluggable `onSessionExpired` callback (R9 choke point) — with
      `src/lib/http.test.ts` written FIRST (stubbed global fetch)
- [x] T009 [P] Implement `src/lib/form.ts`: minimal form helper — controlled
      values, submit-once lock (FR-011), per-field error slots, merge of
      server `details` into field errors (FR-015) — with
      `src/lib/form.test.tsx` written FIRST
- [x] T010 [P] Implement `src/features/auth/api/auth-api.ts`: the 8 calls of
      contracts/api-client.md (register, verifyEmail, resendVerification,
      login, refresh, logout, forgotPassword, resetPassword) + module-level
      in-memory access token (get/set/clear — NEVER exported to storage) +
      session-expiry mapping: 401 SESSION_EXPIRED / AUTH_TOKEN_EXPIRED /
      AUTH_TOKEN_INVALID / AUTH_TOKEN_REQUIRED → invoke onSessionExpired.
      `refresh` sends an EMPTY body (cookie-only). `login` ignores the body's
      refreshToken field. With `auth-api.test.ts` written FIRST (stub http)
- [x] T011 Implement `src/features/auth/session/session-context.tsx` per
      data-model.md Session entity: status 'loading'|'signed-out'|'signed-in',
      user (public shape), one-shot notice; boot = silent cookie-only refresh
      (loading → signed-in or signed-out); `signIn(user)` after login;
      `signOut()` calls api logout → clears token → signed-out + notice;
      `sessionEnded()` sets the "session ended" notice — with
      `session-context.test.tsx` written FIRST
- [x] T012 Implement `src/app/routes.tsx` + `src/app/session-guard.tsx` +
      `src/app/app-shell.tsx`: route table (`/login`, `/register`, `/verify`,
      `/forgot`, `/reset` public; `/` signed-in-only placeholder) with FR-009
      redirects BOTH ways (RequireSignedIn → /login, RequireSignedOut → /),
      minimal shell chrome — with `session-guard.test.tsx` written FIRST
- [x] T013 Wire `src/main.tsx` bootstrap (Router + SessionProvider + global
      css + shell) so the app boots: signed-out → redirect to /login
      placeholder screen; `npm run lint` + `npm run typecheck` + `npm test`
      all green

**Checkpoint**: Foundation ready — app boots with session bootstrap, guards,
and the typed API machinery; user story implementation can begin.

---

## Phase 3: User Story 1 — Sign in (Priority: P1) 🎯 MVP

**Goal**: A returning user signs in with email+password, sees their name on
the signed-in landing, and the session survives a full browser restart.

**Independent Test**: Sign in with a pre-registered verified account →
landing shows the name; close/reopen the browser → still signed in; wrong
credentials → one neutral message (identical for unknown email).

### Tests for User Story 1 (write FIRST, ensure they FAIL)

- [x] T014 [P] [US1] Component tests `src/features/auth/screens/login-screen.test.tsx`:
      neutral failure for wrong password (message must NOT hint email
      existence), disabled/progress state during submit + no double submit
      (one request, FR-011), rate-limited message on AUTH_RATE_LIMITED
      (FR-012), "verify your email first" state with resend action on
      AUTH_EMAIL_NOT_VERIFIED, disabled-account message on
      AUTH_ACCOUNT_DISABLED, server field errors rendered on the fields,
      network failure → retry state (FR-013)
- [x] T015 [P] [US1] E2E `e2e/login-failures.spec.ts` (quickstart S2): setup
      registers+verifies accounts via direct API calls; asserts wrong
      password and unknown email produce BYTE-identical neutral messages,
      disabled account message, 6th-attempt lockout message; no
      password/token visible in DOM

### Implementation for User Story 1

- [x] T016 [US1] Implement `src/features/auth/screens/login-screen.tsx` +
      `login-screen.css`: email+password form (lib/form), neutral
      invalid-credentials banner, verify-first state + resend entry
      (FR-006), forgot-password entry (FR-007), rate-limited +
      disabled-account + network states, all per data-model.md mapping
- [x] T017 [US1] Wire `/login` route in `src/app/routes.tsx` as
      signed-out-only (guard redirects a signed-in user to `/`) — form-only
      page, no shell chrome beyond minimal
- [x] T018 [US1] Implement `src/features/auth/screens/home-screen.tsx` +
      css: minimal signed-in landing per spec Assumptions — shows the
      signed-in user's name (from session context), proof of US1 success

**Checkpoint**: User Story 1 fully works standalone (with an account
registered from the API side): login, persistence, failure states.

---

## Phase 4: User Story 2 — Create account (Priority: P1)

**Goal**: A new visitor registers with name/email/password, gets guided by
field rules, and sees the "check your inbox" confirmation.

**Independent Test**: Register a fresh email → "check your inbox"; then
signing in with those credentials shows the verify-first state (US1's
scenario 4). Duplicate email → clear message.

### Tests for User Story 2 (write FIRST, ensure they FAIL)

- [x] T019 [P] [US2] Component tests `src/features/auth/screens/register-screen.test.tsx`:
      required fields, email format, password policy messages quoting the
      specific violated rule (min length, letter, digit), duplicate email
      banner (AUTH_EMAIL_ALREADY_USED) with link to sign-in, server
      VALIDATION_ERROR details rendered verbatim on fields (FR-015),
      submit-once lock
- [x] T020 [P] [US2] E2E `e2e/register-verify-login.spec.ts` — part 1 (S1
      step 1): register via UI with a fresh email → "check your inbox" state;
      the journey file is completed in US3 (steps 2–6)

### Implementation for User Story 2

- [x] T021 [US2] Implement `src/features/auth/screens/register-screen.tsx` +
      css: name/email/password form with FR-001 field-level guidance,
      success → "check your inbox" confirmation, duplicate-email state with
      "go to sign in" action
- [x] T022 [US2] Wire `/register` route in `src/app/routes.tsx`
      (signed-out-only)

**Checkpoint**: US1 + US2 both work; the registration → verify-first →
login loop is now traversable.

---

## Phase 5: User Story 3 — Email verification (Priority: P2)

**Goal**: The emailed verification link lands on a screen with exactly
three outcomes (verified / already used / expired-invalid) + resend, and
activation completes the S1 journey.

**Independent Test**: Open a fresh link → verified; reopen it → already
used; garbage token → expired-invalid; missing `?token=` → invalid state
WITHOUT a network call.

### Tests for User Story 3 (write FIRST, ensure they FAIL)

- [x] T023 [P] [US3] Component tests `src/features/auth/screens/verify-screen.test.tsx`:
      success → "go to sign in" action, TOKEN_ALREADY_USED → "link already
      used" + resend, TOKEN_INVALID_OR_EXPIRED → "expired or invalid" +
      resend, missing/empty `?token=` → invalid state with NO request
      (assert api stub not called), resend → neutral always-sent
      confirmation (FR-006)
- [x] T024 [P] [US3] E2E `e2e/register-verify-login.spec.ts` — part 2 (S1
      steps 2–6): extract verification link from the API's console-mail log
      (test setup reads the dev server log file like the API's own
      quickstart validator), open it via UI → verified; reopen same link →
      already used; sign in → landing with name; close/reopen browser
      context → still signed in (SC-006)

### Implementation for User Story 3

- [x] T025 [US3] Implement `src/features/auth/screens/verify-screen.tsx` +
      css: reads `?token=` (URLSearchParams, never stored/logged), three
      outcomes + resend per FR-005 — `useSearchParams` from react-router
- [x] T026 [US3] Wire `/verify` route in `src/app/routes.tsx` (public —
      link is consumed signed-out)

**Checkpoint**: Full S1 journey green E2E: register → verify → reuse →
login → restart persistence.

---

## Phase 6: User Story 4 — Password recovery (Priority: P2)

**Goal**: Neutral forgot-password request, reset through the emailed link,
old sessions die server-side, user can sign in with the new password.

**Independent Test**: Request reset for a verified account → neutral
confirmation; complete reset via link → sign in with NEW password works,
OLD one rejected; reused link → already-used.

### Tests for User Story 4 (write FIRST, ensure they FAIL)

- [ ] T027 [P] [US4] Component tests `src/features/auth/screens/forgot-screen.test.tsx`
      + `reset-screen.test.tsx`: forgot — identical neutral confirmation for
      registered vs unregistered emails (assert same rendered text both
      times); reset — missing/empty token → invalid without request,
      password policy messages, success → "sign in with your new password"
      action, TOKEN_ALREADY_USED / TOKEN_INVALID_OR_EXPIRED states
- [ ] T028 [P] [US4] E2E `e2e/password-recovery.spec.ts` (quickstart S3):
      neutral-compare both email cases, reset via console-mail link, new
      password in + old out, link reuse → already used, a session that was
      signed in BEFORE the reset is sent to sign-in with the "session
      ended" notice on its next action (US5 scenario 3 behavior, proven here)

### Implementation for User Story 4

- [ ] T029 [US4] Implement `src/features/auth/screens/forgot-screen.tsx` +
      css (FR-007: always-sent neutral confirmation) — reachable from the
      login screen entry added in T016
- [ ] T030 [US4] Implement `src/features/auth/screens/reset-screen.tsx` +
      css (FR-008: `?token=`, policy-guided new password, single-use link
      states) and wire `/forgot` + `/reset` routes in `src/app/routes.tsx`

**Checkpoint**: US4 works end-to-end; password recovery is fully
self-service.

---

## Phase 7: User Story 5 — Sign out (Priority: P3)

**Goal**: The signed-in landing has a working sign-out control (device-only
session end) and the global session-expiry flow returns dead sessions to
sign-in — never a dead screen.

**Independent Test**: Sign in → Sign out → back at sign-in; reload → still
signed out; a second browser's session survives.

### Tests for User Story 5 (write FIRST, ensure they FAIL)

- [ ] T031 [P] [US5] E2E `e2e/session-lifecycle.spec.ts` (quickstart S4):
      sign out → sign-in screen; reload → still signed out; two browser
      contexts: sign out on one → other stays signed in (FR-003 device-only);
      deep-link guards both directions (signed-out → protected route →
      /login; signed-in → /login → /); server-revoked session → next action
      returns to sign-in with "session ended" notice (FR-014 — session
      revoked by API-side password reset triggers R9)

### Implementation for User Story 5

- [ ] T032 [US5] Implement the sign-out control in
      `src/features/auth/screens/home-screen.tsx` (calls session signOut →
      api logout → signed-out notice → redirect to /login, FR-003) — the
      R9 choke point itself is already in T008/T010; this makes it visible
      and E2E-verifiable

**Checkpoint**: All five stories independently functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Docs, CI, audits, final validation

- [ ] T033 [P] Write `README.md`: what the app is, setup from quickstart.md,
      scripts table, two-terminal dev workflow (API + web), spec links,
      constitution pointer
- [ ] T034 Create `.github/workflows/ci.yml`: on push/PR — lint, typecheck,
      build, `npm test` (Vitest); E2E job checks out the Orders API repo as
      a second path, installs deps, applies migrations to a fresh test DB,
      starts the API (`ACCESS_TOKEN_TTL` default), then runs Playwright —
      red pipeline = not done (constitution Development Workflow)
- [ ] T035 Security audit per SC-005: grep `src/` + `e2e/` for
      localStorage/sessionStorage/document.cookie usage, password/token in
      console.log or rendered DOM; confirm auth-api never exports the token
      beyond the module boundary; record results in
      `specs/001-auth-screens/quickstart.md`
- [ ] T036 Accessibility audit per Principle VIII: every form field has an
      associated `<label>`, every state reachable by keyboard, buttons
      disabled during submit, error messages linked to fields
      (aria-describedby) — fix and note in quickstart.md
- [ ] T037 Run quickstart.md S1–S5 manually against both dev servers and
      record results in `specs/001-auth-screens/quickstart.md` (like the
      Orders API T049 log)
- [ ] T038 Final constitution check (v1.0.0 all 8 principles) + spec/plan/
      tasks consistency review

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies — start immediately
- **Foundational (Phase 2)**: depends on Phase 1 — BLOCKS all user stories
- **US1 (Phase 3)**: depends on Phase 2 — MVP
- **US2 (Phase 4)**: depends on Phase 2; independent of US1 (its E2E asserts
  the US1 verify-first state, so US1's login screen must exist first —
  run US1 before US2 or stub that single assertion)
- **US3 (Phase 5)**: depends on US2's registration screen existing (journey
  continues it); verify-screen itself only needs Phase 2
- **US4 (Phase 6)**: depends on Phase 2 + T016's forgot entry point;
  independent of US2/US3 screens
- **US5 (Phase 7)**: depends on US1 (home-screen exists)
- **Polish (Phase 8)**: depends on all stories complete

### User Story Dependencies

- **US1 (P1)**: Foundational only → first story, delivers the MVP loop with
  an API-side registered account
- **US2 (P1)**: Foundational (+US1 screen for the verify-first assertion)
- **US3 (P2)**: US2's journey file; verify-screen logic needs only
  Foundational
- **US4 (P2)**: Foundational + login entry point
- **US5 (P3)**: US1's home-screen

### Within Each Story

1. Tests written FIRST and confirmed FAILING (constitution IV)
2. Screen implementation
3. Route wiring
4. Story checkpoint — verify independently before moving on

### Parallel Opportunities

- Phase 1: T002–T006 all [P] after T001
- Phase 2: T007–T010 all [P] (different files); T011 → T012 → T013
  sequential (context → guards → bootstrap)
- Story phases: the two test tasks of each story are [P]; US3/US4's
  screen-implementation tasks are independent files once their tests fail

---

## Implementation Strategy

### MVP First (US1 only)

1. Phase 1 + Phase 2 → foundation
2. Phase 3 (US1) → sign-in works against the real API with an API-side
   seeded account
3. **STOP and VALIDATE**: T014/T015 green + manual S2 checks
4. The app has a real (if minimal) working door

### Incremental Delivery

1. Foundation → US1 (MVP!) → validate
2. +US2 → validate (full registration funnel start)
3. +US3 → validate (S1 journey complete E2E)
4. +US4 → validate (self-service recovery)
5. +US5 → validate (session lifecycle closed)
6. Polish → CI green → constitution check → done

### Single-Developer Path (this project)

Sequential by phase order T001→T038; [P] tasks are file-level parallelism
opportunities (batch them in one commit each), not staffing advice.

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps task to spec user story for traceability
- Every E2E spec header MUST document its quickstart.md scenario letters
- Verify tests FAIL before implementing (TDD gate — per story)
- Commit after each task or logical group (mirror the Orders API practice:
  one commit per story chunk, conventional-commit style `feat(auth-screens): …`)
- All error-code → UI behavior comes from `data-model.md` — never invent
  server behavior; the API contract (`contracts/api-client.md`) is frozen
- Avoid: vague tasks, same-file conflicts, cross-story dependencies that
  break story independence
