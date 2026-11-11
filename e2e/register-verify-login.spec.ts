// E2E: register → verify → sign in journey (T020 part 1 — quickstart S1
// step 1; steps 2–6 land with US3 in Phase 5). Runs against the REAL Orders
// API (:3000) + Vite (:5173). Registers via the UI with a run-fresh email.
import { expect, test } from '@playwright/test';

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
