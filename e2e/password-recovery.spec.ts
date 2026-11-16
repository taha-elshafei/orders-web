// E2E: password recovery (T028) — quickstart S3 (spec US4). Runs against the
// REAL Orders API (:3000) + Vite (:5173). The recovery account is seeded
// directly into the dev DB (helpers/seed.ts); reset links come from the API's
// console-mail log (helpers/mail-log.ts).
import { expect, test } from '@playwright/test';
import { tokenFromLink, waitForMailLink } from './helpers/mail-log.js';
import { deleteSeedUsers, seedUsers } from './helpers/seed.js';

const EMAIL_ROOT = 'e2e-s3.';
const RUN_ID = Date.now().toString(36);
const OLD_PASSWORD = 'correct-horse-9';
const NEW_PASSWORD = 'fresh-pass-42';

test.beforeAll(async () => {
  await seedUsers([
    {
      email: `${EMAIL_ROOT}resetee-${RUN_ID}@test.local`,
      password: OLD_PASSWORD,
      verified: true,
      active: true,
    },
  ]);
});

test.afterAll(async () => {
  await deleteSeedUsers(EMAIL_ROOT);
});

/** Submits the forgot-password screen. */
async function requestReset(page: import('@playwright/test').Page, email: string) {
  await page.goto('/forgot');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
}

test('S3.1 — the confirmation is IDENTICAL for a registered and an unknown email', async ({ page }) => {
  await requestReset(page, `${EMAIL_ROOT}resetee-${RUN_ID}@test.local`);
  const first = page.getByTestId('forgot-confirmation');
  await expect(first).toBeVisible();
  const registeredText = await first.textContent();

  await requestReset(page, `${EMAIL_ROOT}nobody-${RUN_ID}@test.local`);
  const second = page.getByTestId('forgot-confirmation');
  await expect(second).toBeVisible();
  const unknownText = await second.textContent();

  expect(unknownText).toBe(registeredText);
});

test('S3.2-3.5 — reset via link: new password in, old out, reuse dead, live session returned to sign-in', async ({ browser, page }) => {
  const email = `${EMAIL_ROOT}resetee-${RUN_ID}@test.local`;

  // A session signed in BEFORE the reset (page A, its own context).
  const before = await browser.newContext();
  const pageA = await before.newPage();
  await pageA.goto('/login');
  await pageA.getByLabel('Email').fill(email);
  await pageA.getByLabel('Password').fill(OLD_PASSWORD);
  await pageA.getByRole('button', { name: 'Sign in' }).click();
  await expect(pageA.getByTestId('header-user-name')).toContainText('E2E Seed');

  // S3.1: request the reset through the UI on a second page.
  await requestReset(page, email);
  await expect(page.getByTestId('forgot-confirmation')).toBeVisible();

  // The emailed reset link lands on the app's reset screen with its token.
  const link = await waitForMailLink(email, 'reset-password');
  const token = tokenFromLink(link);

  // S3.2: open the link → set a new password → success invites sign-in.
  await page.goto(`/reset?token=${token}`);
  await page.getByLabel('New password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Set new password' }).click();
  await expect(page.getByTestId('reset-success')).toContainText(/sign in with your new password/i);

  // S3.4: reusing the SAME link → the server rejects it as already used
  // (the token state is only knowable on submission — the reset endpoint
  // consumes the token, so there is no validate-only call).
  await page.goto(`/reset?token=${token}`);
  await page.getByLabel('New password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Set new password' }).click();
  await expect(page.getByTestId('reset-already-used')).toContainText(/already used/i);

  // S3.3: the OLD password is rejected (neutral), the NEW one signs in.
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(OLD_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('auth-banner')).toHaveText('Invalid email or password.');

  await page.getByLabel('Password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('header-user-name')).toContainText('E2E Seed');

  // S3.5: page A (signed in BEFORE the reset) interacts again → returned to
  // sign-in with the "session ended" notice — never a dead screen (FR-014).
  await pageA.reload();
  await expect(pageA.getByTestId('session-notice')).toHaveText(
    'Your session has ended. Please sign in again.',
  );
  await before.close();
});
