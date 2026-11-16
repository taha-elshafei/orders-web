// E2E: register → verify → sign in journey (T020 part 1 — quickstart S1
// step 1; steps 2–6 land with US3 in Phase 5). Runs against the REAL Orders
// API (:3000) + Vite (:5173). Registers via the UI with a run-fresh email.
import { expect, test } from '@playwright/test';
import { tokenFromLink, waitForVerificationLink } from './helpers/mail-log.js';

// Run-fresh email: the generic limiter is keyed per-IP, and reruns of the
// journey must not collide with accounts from earlier runs.
const RUN_ID = Date.now().toString(36);
const FRESH_EMAIL = `e2e-s1-${RUN_ID}@test.local`;
const PASSWORD = 'correct-horse-9';

test('registering a fresh email through the UI ends at "check your inbox" (S1 step 1)', async ({ page }) => {
  await page.goto('/register');

  await page.getByLabel('Name').fill('E2E Journey');
  await page.getByLabel('Email').fill(FRESH_EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  const confirmation = page.getByTestId('register-success');
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toContainText(/check your inbox/i);

  // No password value is ever visible in the DOM (SC-005).
  const body = await page.locator('body').textContent();
  expect(body).not.toContain(PASSWORD);
});

test('a locally-invalid submission shows rule-specific guidance without a request (S1 guidance)', async ({ page }) => {
  await page.goto('/register');

  await page.getByLabel('Name').fill('E2E Journey');
  await page.getByLabel('Email').fill('not-an-email');
  await page.getByLabel('Password').fill('sh0rt');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await expect(page.getByText('Password must be at least 8 characters long.')).toBeVisible();

  // The server never saw it: retrying with valid data must NOT hit a
  // duplicate-email error from THIS screen's earlier attempt.
  await page.getByLabel('Email').fill(`e2e-s1-valid-${RUN_ID}@test.local`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByTestId('register-success')).toContainText(/check your inbox/i);
});

test('an already-registered email shows the duplicate banner with a sign-in action', async ({ page }) => {
  // First registration consumes the fresh email.
  await page.goto('/register');
  await page.getByLabel('Name').fill('E2E Duplicate');
  await page.getByLabel('Email').fill(`e2e-s1-dup-${RUN_ID}@test.local`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByTestId('register-success')).toBeVisible();

  // Same email again → the SERVER's duplicate error + go-to-sign-in action.
  await page.goto('/register');
  await page.getByLabel('Name').fill('E2E Duplicate');
  await page.getByLabel('Email').fill(`e2e-s1-dup-${RUN_ID}@test.local`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByTestId('auth-banner')).toHaveText('This email is already in use.');
  await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
});

// ── Part 2 (T024): quickstart S1 steps 2–6 — verify → reuse → sign in ──
// One sequential test: the journey shares one account + one link.

test('S1 journey steps 2-6: verify-first, verified, already-used, sign-in, restart persistence', async ({ browser, page }) => {
  const email = `e2e-s1-verify-${RUN_ID}@test.local`;

  // Step 1 (setup): register via the UI → "check your inbox".
  await page.goto('/register');
  await page.getByLabel('Name').fill('E2E Verify');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByTestId('register-success')).toBeVisible();

  // Step 2: signing in BEFORE verification → the verify-first state.
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('auth-banner')).toHaveText(
    'Please verify your email before signing in.',
  );
  await expect(page.getByTestId('resend-verification')).toBeVisible();

  // The emailed link lands on the app's verify screen with its token.
  const link = await waitForVerificationLink(email);
  const token = tokenFromLink(link);
  expect(token.length).toBeGreaterThan(10);

  // Step 3: open the verification link → verified → "go to sign in".
  await page.goto(`/verify?token=${token}`);
  await expect(page.getByTestId('verify-success')).toContainText(/verified/i);
  await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');

  // Step 4: reopen the SAME link → "link already used" + resend.
  await page.goto(`/verify?token=${token}`);
  await expect(page.getByTestId('verify-already-used')).toContainText(/already used/i);
  await expect(page.getByRole('button', { name: 'Resend verification email' })).toBeVisible();

  // Step 5: sign in with the now-verified account → session visible on the
  // public landing's header.
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('header-user-name')).toContainText('E2E Verify');

  // Step 6 (SC-006): "close the browser, reopen" — a fresh context restored
  // with the saved cookies must still be signed in (httpOnly cookie flow).
  const storageState = await page.context().storageState();
  const reopened = await browser.newContext({ storageState });
  const restoredPage = await reopened.newPage();
  await restoredPage.goto('/');
  await expect(restoredPage.getByTestId('header-user-name')).toContainText('E2E Verify');
  await reopened.close();
});

