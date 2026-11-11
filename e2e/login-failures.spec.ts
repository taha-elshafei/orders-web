// E2E: sign-in failures (T015) — quickstart S2 (spec US1). Runs against the
// REAL Orders API (:3000) + the dev Vite server (:5173). Accounts are seeded
// directly into the dev DB (see helpers/seed.ts) to stay deterministic and
// re-runnable; they are deleted in afterAll.
import { expect, test } from '@playwright/test';
import { deleteSeedUsers, seedUsers } from './helpers/seed.js';

const EMAIL_ROOT = 'e2e-s2.';
const CORRECT_PASSWORD = 'correct-horse-9';
const WRONG_PASSWORD = 'wrong-pass-1';

// The API's login rate limiter is IN-MEMORY, keyed email+IP, window 15min
// (RATE_LOGIN_MAX=5). Run-unique emails give every run a fresh counter —
// otherwise the second run starts already rate-limited.
const RUN_ID = Date.now().toString(36);
const EMAIL_PREFIX = `${EMAIL_ROOT}${RUN_ID}.`;

test.beforeAll(async () => {
  await seedUsers([
    { email: `${EMAIL_PREFIX}wrongpw@test.local`, password: CORRECT_PASSWORD, verified: true, active: true },
    { email: `${EMAIL_PREFIX}disabled@test.local`, password: CORRECT_PASSWORD, verified: true, active: false },
    { email: `${EMAIL_PREFIX}lockout@test.local`, password: CORRECT_PASSWORD, verified: true, active: true },
  ]);
});

test.afterAll(async () => {
  // Delete THIS run's rows and any leftovers from earlier runs.
  await deleteSeedUsers(EMAIL_ROOT);
});

/** Fills the login form and submits. */
async function attempt(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('wrong password and unknown email show the SAME neutral message (no email hint)', async ({ page }) => {
  // Wrong password on a REAL account.
  await attempt(page, `${EMAIL_PREFIX}wrongpw@test.local`, WRONG_PASSWORD);
  const banner = page.getByTestId('auth-banner');
  await expect(banner).toBeVisible();
  const wrongPasswordText = await banner.textContent();
  expect(wrongPasswordText).toContain('Invalid email or password.');
  expect(wrongPasswordText).not.toContain(EMAIL_PREFIX);

  // Unknown email, same wrong password → byte-identical message.
  await attempt(page, `${EMAIL_PREFIX}nobody@test.local`, WRONG_PASSWORD);
  const unknownBanner = page.getByTestId('auth-banner');
  await expect(unknownBanner).toBeVisible();
  const unknownEmailText = await unknownBanner.textContent();
  expect(unknownEmailText).toBe(wrongPasswordText);
});

test('no password value is ever visible in the DOM (SC-005)', async ({ page }) => {
  await attempt(page, `${EMAIL_PREFIX}wrongpw@test.local`, WRONG_PASSWORD);
  await expect(page.getByTestId('auth-banner')).toBeVisible();
  const body = await page.locator('body').textContent();
  expect(body).not.toContain(WRONG_PASSWORD);
  expect(body).not.toContain(CORRECT_PASSWORD);
});

test('disabled account shows the disabled message', async ({ page }) => {
  await attempt(page, `${EMAIL_PREFIX}disabled@test.local`, CORRECT_PASSWORD);
  await expect(page.getByTestId('auth-banner')).toHaveText('This account is disabled.');
});

test('six rapid failed attempts hit the rate limit (429 path)', async ({ page }) => {
  const email = `${EMAIL_PREFIX}lockout@test.local`;

  // Five failed attempts are answered with the neutral message...
  for (let attemptNo = 1; attemptNo <= 5; attemptNo += 1) {
    await attempt(page, email, WRONG_PASSWORD);
    await expect(page.getByTestId('auth-banner')).toHaveText('Invalid email or password.');
  }

  // ...the SIXTH is answered with the rate-limited message (FR-012).
  await attempt(page, email, WRONG_PASSWORD);
  await expect(page.getByTestId('auth-banner')).toHaveText(
    'Too many attempts. Please try again later.',
  );
});
