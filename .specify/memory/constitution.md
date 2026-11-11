<!--
SYNC IMPACT REPORT
Version change: (none — initial ratification) → 1.0.0
Added sections: all (initial document)
  - 8 core principles adapted from the sibling Orders API constitution for a
    frontend SPA (server-source-of-truth, feature-modular SPA, minimal auth
    surface, test-first, real integrations, every-failure-has-a-path,
    YAGNI, honest accessible UI)
  - Technology Constraints (React 19 + Vite 7 + TS strict fixed at plan time)
  - Development Workflow (SDD + CI gate)
  - Governance
Removed sections: (none)
Follow-up TODOs: (none)
-->
# OrdersWeb Constitution

## Core Principles

### I. Server Is the Source of Truth

The Orders API is the single, authoritative enforcement point for every rule.
The client MAY validate input for guidance and fast feedback, but it MUST
never be the defense layer: any server validation failure MUST be surfaced
verbatim (field + message), and no business or auth rule is ever
re-implemented client-side as if it were authoritative. Session state is
always derived from server responses — the client never decides on its own
that a token or a session is valid.

### II. Feature-Modular SPA

The app is composed of strictly bounded feature folders. Each feature lives
under `src/features/<name>/` and owns its screens, API calls, components, and
internal state. Shared, feature-agnostic machinery lives in `src/lib/` (http
client, error parsing, form helper) and `src/app/` (router, shell, providers).
Features MUST NOT reach into another feature's internals; cross-feature
communication happens only through public components or shared `lib/`
machinery. Extracting a feature into its own package later MUST remain
possible without rewriting its internals.

### III. Minimal Auth Surface (NON-NEGOTIABLE)

No authentication material is ever exposed to JavaScript-reachable storage or
interfaces. The refresh token travels ONLY in the API-set httpOnly cookie —
the client never reads, writes, stores, or displays it. The access token
lives ONLY in module memory for the tab's lifetime and is never persisted,
logged, or rendered. Passwords are never logged or displayed. Any change that
would put a token, password, or session secret into `localStorage`,
`sessionStorage`, a global variable rendered in the UI, or a log line is a
constitution violation.

### IV. Test-First (NON-NEGOTIABLE)

Tests are written before the implementation that satisfies them: a failing
test per behavior, then code, then green — per story, without exception.
Component/unit tests (Vitest + React Testing Library) are colocated with
their sources. Every user story ships with automated coverage of its
success and failure paths before the feature is considered done.

### V. Real Integrations (NON-NEGOTIABLE)

The SPA is validated against the REAL Orders API, not a lookalike. E2E
journeys (Playwright) run against the actual dev API — including its real
cookie transport, CORS behavior, error envelope, and rate limits. Fast jsdom
tests MAY stub the auth-api module boundary, but mocked network layers or
fake auth servers are forbidden for integration verification. A journey that
only passes against mocks proves nothing and does not count as done.

### VI. Every Failure Has a Path

Errors are handled at exactly one choke point (the API client + session
context) and rendered as human-readable screen states. Every failure —
invalid credentials, used/expired links, rate limits, disabled accounts,
network failure, session expiry — MUST resolve to a state that says what
happened and offers exactly one obvious next action (retry, resend, or
fix-the-field). Silent swallowing of failures is forbidden; raw technical
errors, stack traces, or bare codes MUST never reach the user alone. The
server's `x-correlation-id` is surfaced so support can trace any failure.

### VII. Simplicity (YAGNI)

Build the smallest thing that satisfies the current spec. Dependencies are
added only when a spec actively needs them — no speculative state libraries,
form libraries, UI frameworks, or abstractions. Every abstraction must be
justified by an actual current need. Scope grows later via new feature
specs, never via speculative code.

### VIII. Honest, Accessible UI

The interface never lies: every async action shows an unambiguous in-flight
state (disabled controls / progress) and cannot be double-submitted; success
and failure states are equally explicit; each state offers one obvious next
action. Screens are keyboard-navigable with labeled, associated form fields.
Loading, empty, error, and success are first-class designed states, not
afterthoughts.

## Technology Constraints

- **Tooling runtime**: Node.js 24 LTS for build/test tooling. **Language:
  TypeScript (strict) is mandatory** across all source.
- **Framework**: React 19 + Vite 7, decided at this project's first
  `/speckit-plan` and fixed for the whole codebase. No meta-framework
  (SSR/Next) unless a future spec formally amends this.
- **Routing**: React Router 7 (library mode) — the signed-in/signed-out
  navigation rule is path-based and enforced by route guards.
- **API dependency**: the Orders API (separate repo) is the fixed backend
  contract; its base URL comes from `VITE_API_URL`. This repository contains
  NO backend code and NO auth logic of its own.
- **Session transport**: httpOnly cookie for the refresh token + memory-only
  access token, per Principle III.
- **State**: a single session context; no global state-management library
  until a spec demands one.
- **Styling**: plain CSS with design tokens (CSS custom properties) + CSS
  modules per screen; no UI framework until a spec demands one.
- **Testing**: Vitest + React Testing Library (component/unit) and Playwright
  against the real API (E2E), per Principles IV–V.
- **CI/CD**: a pipeline (GitHub Actions or equivalent) is part of the
  project's definition — it must run lint, typecheck, build, component tests,
  and E2E on every push. Deployment is added when an environment exists; the
  pipeline structure comes first.
- **Secrets**: the client bundle is public by definition — NO secrets ever
  enter it. The only environment value is the public API base URL.
- **Locale**: English for the first iteration; localization is a future
  feature.

## Development Workflow

- All work follows Spec-Driven Development: each feature goes through
  `/speckit-specify` → (optional) `/speckit-clarify` → `/speckit-plan` →
  `/speckit-tasks` → (optional) `/speckit-analyze` → `/speckit-implement`.
- Feature branch per feature; the plan and tasks documents are committed
  before implementation starts.
- The CI pipeline MUST pass (lint + typecheck + tests + E2E) before a feature
  is considered done; a red pipeline means the feature is not done.
- A feature is "done" only when its tests pass locally and in CI, its E2E
  journeys pass against the real API, and the manual acceptance steps in its
  quickstart are verified.
- Refactors that cross feature boundaries require an updated spec before code
  changes.

## Governance

- This constitution supersedes ad-hoc decisions: when a task conflicts with a
  principle, the principle wins unless formally amended.
- Amendments: propose the change in conversation, update this file, and bump
  the version (MAJOR for principle removals/redefinitions, MINOR for new
  principles or materially expanded guidance, PATCH for clarifications).
- Every feature's `/speckit-plan` MUST verify its design against these
  principles; violations must be either fixed or explicitly justified and
  recorded in the plan.
- Use the feature's spec/plan/tasks documents for runtime development
  guidance.

**Version**: 1.0.0 | **Ratified**: 2026-11-11 | **Last Amended**: 2026-11-11
