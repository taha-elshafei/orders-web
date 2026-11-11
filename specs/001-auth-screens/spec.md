# Feature Specification: Auth Screens

**Feature Branch**: `001-auth-screens`

**Created**: 2026-11-11

**Status**: Draft

**Input**: User description: "React frontend for the Orders platform — first feature: the authentication screens only (register, email verification, login, forgot/reset password, logout), talking to the existing Orders API, with the refresh token transported in an httpOnly cookie"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in (Priority: P1)

A returning user opens the app, enters their email and password, and is signed
in. After signing in they see a personalized landing state (their name) and
their session survives closing and reopening the browser — they only sign in
again when they choose to sign out or their session genuinely expires.

**Why this priority**: Without sign-in nothing else in the app can ever be
reached; every later feature (browsing, ordering, payment) sits behind it.

**Independent Test**: Can be fully tested by signing in with a known
registered+verified account and observing the personalized landing state, then
reopening the browser and still being signed in. Delivers immediate value: the
door into the platform.

**Acceptance Scenarios**:

1. **Given** a registered, verified account, **When** the user submits correct
   credentials, **Then** they land on the signed-in state and their name is
   visible without re-entering anything.
2. **Given** the signed-in state, **When** the user closes and reopens the
   browser and returns to the app, **Then** they are still signed in (no
   re-prompt for credentials).
3. **Given** a wrong password or an unknown email, **When** the user submits
   the form, **Then** one neutral message explains the credentials were not
   accepted — with no hint whether the email exists.
4. **Given** a registered but NOT yet verified account, **When** the user
   submits correct credentials, **Then** they see a clear "verify your email
   first" state with a way to request a fresh verification link.
5. **Given** a disabled account, **When** the user submits correct
   credentials, **Then** they see a "this account is disabled" message and
   remain signed out.
6. **Given** repeated failed attempts at the same email, **When** the server
   applies its rate limit, **Then** the user sees a "too many attempts, try
   again later" message (never a generic app crash).

### User Story 2 - Create account (Priority: P1)

A new visitor creates an account with name, email, and password. The form
guides them through the rules before submission (required fields, email
format, password rules), and on success they are told to check their inbox to
verify their email — the account exists but is not yet usable for signing in.

**Why this priority**: Registration is the top of the funnel; without it there
are no users to sign in. Paired with sign-in as the minimum viable loop.

**Independent Test**: Can be fully tested by registering with a fresh email
and observing the "check your inbox" confirmation; then attempting to sign in
with those credentials produces the "verify your email first" state (US1
scenario 4). Delivers value: new users can onboard.

**Acceptance Scenarios**:

1. **Given** valid, unused details, **When** the user submits the form,
   **Then** they see a success confirmation instructing them to check their
   email for a verification link.
2. **Given** an email that is already registered, **When** the user submits
   the form, **Then** they see a clear "email already in use" message.
3. **Given** a password shorter than the policy or without the required
   character mix, **Then** the field shows the specific rule it violates and
   the form is not submitted until it complies.
4. **Given** a malformed email or empty required field, **When** the user
   submits, **Then** the offending field is highlighted with a specific
   message and no request misleads the user with a generic failure.

### User Story 3 - Email verification (Priority: P2)

After registering, the user opens the emailed link, which lands them on a
verification screen. The screen confirms success, or explains exactly what
went wrong (link already used / expired / unknown) and offers a resend
action.

**Why this priority**: Required to activate accounts, but a user can be
mid-flow on US1/US2 screens independently; it completes the registration
journey rather than blocking its start.

**Independent Test**: Can be fully tested by registering (US2), then opening
a verification link and observing the confirmed state; reusing the same link
again must show the "already used" state with resend available.

**Acceptance Scenarios**:

1. **Given** an unused, valid verification link, **When** the user opens it,
   **Then** the screen shows success and invites them to sign in.
2. **Given** an already-consumed verification link, **When** the user opens
   it again, **Then** they see "link already used" with a resend option.
3. **Given** an expired or invalid link, **When** the user opens it, **Then**
   they see "link expired or invalid" with a resend option.
4. **Given** a verification screen, **When** the user requests a resend,
   **Then** they get a neutral confirmation that a link was sent (the app
   never reveals whether that email has an account).

### User Story 4 - Password recovery (Priority: P2)

A user who forgot their password requests a reset from the sign-in screen.
They always see a neutral confirmation (never revealing whether the email is
registered), then use the emailed link to open a reset screen, set a new
password, and can immediately sign in with it — all their previous sign-ins
become invalid for security.

**Why this priority**: Essential for account retention, but only reachable
once sign-in and registration exist; it is a recovery path, not a front door.

**Independent Test**: Can be fully tested by requesting a reset for a
verified account, completing the reset through the link, then signing in with
the new password (and failing with the old one).

**Acceptance Scenarios**:

1. **Given** the forgot-password screen, **When** the user submits any
   well-formed email, **Then** they see the same neutral "if this email
   exists, a reset link was sent" confirmation — whether or not it is
   registered.
2. **Given** a valid, unused reset link, **When** the user sets a new
   password that satisfies the policy, **Then** they see success and can sign
   in with the new password.
3. **Given** the same reset link used twice, **When** the second attempt is
   submitted, **Then** the user sees "link already used" and can request a
   fresh one.
4. **Given** a completed password reset, **When** the user (or a thief with
   an old session) tries to use any previously signed-in session, **Then**
   those sessions no longer work and the app returns them to sign-in.

### User Story 5 - Sign out (Priority: P3)

A signed-in user chooses to sign out (or their session has expired). The app
ends the session on this device only, clears the session cookie, and returns
them to the sign-in screen. Other devices stay signed in.

**Why this priority**: Completeness of the session lifecycle; the app is
usable without it (session simply persists), but it is expected behavior for
shared devices.

**Independent Test**: Can be fully tested by signing in, choosing sign out,
and observing the return to the sign-in screen with a reload keeping the user
signed out.

**Acceptance Scenarios**:

1. **Given** the signed-in state, **When** the user chooses "Sign out",
   **Then** they are returned to the sign-in screen and reloading the app
   keeps them signed out.
2. **Given** a signed-in session on device A and another on device B, **When**
   the user signs out on device A, **Then** device B remains signed in.
3. **Given** a session that expired server-side (or was revoked), **When** the
   user interacts with the app, **Then** they are transparently returned to
   the sign-in screen with a "your session has ended, please sign in again"
   message — never a dead screen.

### Edge Cases

- What happens when the API is unreachable (server down, offline)? Every
  screen shows a human-readable "something went wrong, try again" state with a
  retry action — never a blank screen or a console-only error.
- What happens when any response reports a rate limit? The screen shows a
  dedicated "too many attempts" message including a sense of when to retry.
- What happens when the server rejects a field after submission (e.g., a rule
  changed server-side)? The exact field error from the server is shown next to
  the field, not swallowed.
- What happens when a signed-in user manually navigates to a sign-in/register
  screen? They are redirected to their signed-in state instead of seeing the
  form.
- What happens when a signed-out user reaches a signed-in-only screen? They
  are redirected to sign-in.
- What happens when the user double-submits or the network is slow? Buttons
  disable while a request is in flight; submissions cannot duplicate.
- What happens when the user pastes a verification/reset link with a missing
  or empty token parameter? The screen shows the "link expired or invalid"
  state rather than submitting an empty token.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST provide a registration screen accepting name,
  email, and password, and MUST show field-level messages for every rule the
  account must satisfy before allowing submission.
- **FR-002**: The app MUST provide a sign-in screen accepting email and
  password, and MUST show a single neutral message when credentials are not
  accepted (identical for wrong password and unknown email).
- **FR-003**: The app MUST provide a sign-out control in the signed-in state
  that ends the session on the current device and returns the user to the
  sign-in screen.
- **FR-004**: The app MUST treat the session as managed by the browser
  automatically: the user MUST never see, copy, or be asked to paste any
  session credential, and the session MUST survive a full browser restart
  without user action.
- **FR-005**: The app MUST provide a verification screen reached from emailed
  verification links that reports one of exactly three outcomes: verified,
  already used, or expired/invalid — with a resend action on the failure
  states.
- **FR-006**: The app MUST let an unverified user request a fresh verification
  link from the sign-in state, with a neutral always-sent confirmation.
- **FR-007**: The app MUST provide a forgot-password entry from the sign-in
  screen that always responds with the same neutral confirmation regardless
  of whether the email is registered.
- **FR-008**: The app MUST provide a reset-password screen reached from
  emailed reset links that accepts a new password, enforces the same field
  rules as registration, and reports used/expired/invalid links distinctly.
- **FR-009**: The app MUST enforce a signed-in/signed-out navigation rule:
  signed-out users cannot reach signed-in-only screens and vice versa, using
  redirects rather than error screens.
- **FR-010**: The app MUST render every server-reported failure as a
  human-readable message with at least one recovery action (retry, resend,
  or fix-the-field), and MUST never render raw technical errors, stack
  traces, or codes alone.
- **FR-011**: The app MUST show unambiguous in-flight feedback (disabled
  buttons / progress indication) for every network operation and MUST prevent
  duplicate submissions.
- **FR-012**: The app MUST show a dedicated rate-limit message ("too many
  attempts — try again later") whenever the server reports one.
- **FR-013**: The app MUST show an offline/network-failure state with a retry
  action on every screen when the API cannot be reached.
- **FR-014**: The app MUST show a session-expired message and route the user
  to sign-in when the server reports their session is no longer valid.
- **FR-015**: The app MUST treat the server as the single source of truth for
  account rules: client-side checks may guide the user, but any server
  validation failure MUST be surfaced exactly as reported (field and
  message).
- **FR-016**: The app MUST NOT display or log passwords, emailed tokens, or
  session material anywhere in the interface at any point.

### Key Entities *(include if feature involves data)*

- **Account**: A person's identity on the platform — name, email, whether the
  email is verified, and an account state (active/disabled). One account may
  have zero or more sessions.
- **Session**: A signed-in presence on one device, created at sign-in,
  renewable silently, and endable by sign-out, password reset, or server-side
  revocation. A session always belongs to exactly one account.
- **One-time token**: A link-bound secret (email verification or password
  reset) that is single-use and short-lived; its screen outcomes are success,
  already-used, or expired/invalid.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new visitor can go from landing on the registration screen to
  a confirmed "check your inbox" state in under 90 seconds of active
  interaction (excluding email delivery time).
- **SC-002**: A returning user with a verified account reaches the signed-in
  state from the sign-in screen in under 15 seconds.
- **SC-003**: At least 95% of first-time users complete registration and
  verification without external help, guided only by the screens' messages.
- **SC-007 (qualitative)**: Every failure path defined in this spec
  (invalid credentials, used/expired links, rate limit, network failure,
  disabled account, session end) resolves to a screen that states what
  happened and offers exactly one obvious next action — verified by walking
  each path in the edge-case list and finding no dead ends.
- **SC-004**: A user who forgot their password can restore access entirely
  self-service (request → email link → reset → sign in) in under 3 minutes
  excluding email delivery time.
- **SC-005**: Zero security-material leaks: no password, token, or session
  credential is ever visible in the UI or persisted anywhere JS-reachable
  (verified by inspection and by automated interaction tests).
- **SC-006**: Session continuity works: a signed-in user who closes and
  reopens the browser within the session's lifetime is still signed in, with
  no visible re-authentication step.

## Assumptions

- **Backend exists**: The Orders API (repo `D:\Projects\Orders`, feature 002)
  already provides all required endpoints (register, verify-email,
  resend-verification, login, refresh, logout, forgot-password,
  reset-password) with a uniform error envelope, cookie-based session
  transport, and CORS configured for this app's origin. No backend changes
  are in scope for this feature.
- **Separate repository**: This frontend lives in its own repository
  (`OrdersWeb`); it communicates with the API over HTTP only.
- **Stack decision (user-approved)**: The app is a client-side SPA built with
  React + Vite; this is a settled architectural decision, not a subject of
  this spec's user stories.
- **Minimal signed-in state**: This feature includes only a minimal
  personalized landing state (user's name + sign-out control) as proof of the
  session lifecycle. Actual product surfaces (catalog, orders, payments) are
  future features.
- **Locale**: Screens are in English for this iteration; localization is a
  future concern.
- **Email delivery**: The API sends emails; this feature never sends email
  itself. In development, links are obtainable from the API's console-mail
  output.
- **Rate limits and lockouts are server-defined**: The app only renders the
  server's verdict; it does not implement its own attempt counting.
