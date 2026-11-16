// E2E: session lifecycle (T031) — quickstart S4 (spec US5). Runs against the
// REAL Orders API (:3000) + Vite (:5173). The lifecycle account is seeded
// directly into the dev DB (helpers/seed.ts); server-side revocation deletes
// its session rows the same way the API's password-reset does.
import { expect, test } from '@playwright/test';
import { deleteSeedUsers, revokeSessions, seedUsers } from './helpers/seed.js';

const EMAIL_ROOT = 'e2e-s4.';
const RUN_ID = Date.now().toString(36);
const PASSWORD = 'correct-horse-9';

test.beforeAll(async () => {
  await seedUsers([
    {
      email: `${EMAIL_ROOT}lifecycle-${RUN_ID}@test.local`,
      password: PASSWORD,
      verified: true,
      active: true,
    },
  ]);
});

test.afterAll(async () => {
  await deleteSeedUsers(EMAIL_ROOT);
});

/** Signs the seeded account in through the UI and waits for the landing. */
async function signIn(page: import('@playwright/test').Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('header-user-name')).toContainText('E2E Seed');
}

test('S4.1 — sign out returns to sign-in; reload stays signed out (FR-003)', async ({ page }) => {
  const email = `${EMAIL_ROOT}lifecycle-${RUN_ID}@test.local`;
  await signIn(page, email);

  await page.getByRole('button', { name: 'Sign out' }).click();

  // Back at the sign-in screen with the one-shot "signed out" notice.
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByTestId('session-notice')).toHaveText('You have signed out.');

  // Reloading keeps the user signed out — and shows NO stale notice
  // (an explicit sign-out is not a "session ended" event).
  await page.reload();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByTestId('session-notice')).toHaveCount(0);
});

test('S4.2 — sign out on device A leaves device B signed in (FR-003 device-only)', async ({ browser, page }) => {
  const email = `${EMAIL_ROOT}lifecycle-${RUN_ID}@test.local`;

  const deviceB = await browser.newContext();
  const pageB = await deviceB.newPage();
  await signIn(pageB, email);

  await signIn(page, email);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  // Device B reloads → its OWN cookie session is untouched.
  await pageB.reload();
  await expect(pageB.getByTestId('header-user-name')).toContainText('E2E Seed');
  await deviceB.close();
});

test('S4.3 — deep-link guards work BOTH ways (FR-009)', async ({ page }) => {
  const email = `${EMAIL_ROOT}lifecycle-${RUN_ID}@test.local`;

  // Signed-out deep link to the PUBLIC root → the catalog home renders
  // (browsing is anonymous, FR-003) — no bounce.
  await page.goto('/');
  await expect(page.getByTestId('restaurants-list')).toBeVisible();

  // Signed-in visit to /login → bounced back to the landing.
  await signIn(page, email);
  await page.goto('/login');
  await expect(page.getByTestId('header-user-name')).toContainText('E2E Seed');
});

test('S4.4 — server-revoked session: next visit returns to sign-in with the "session ended" notice (FR-014)', async ({ page }) => {
  const email = `${EMAIL_ROOT}lifecycle-${RUN_ID}@test.local`;
  await signIn(page, email);

  // The server kills the session out-of-band (same effect as the API's
  // password-reset revocation).
  await revokeSessions(EMAIL_ROOT);

  // The user interacts again → never a dead screen: signed-in landing with
  // the session-ended notice path (was-signed-in tab boot).
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByTestId('session-notice')).toHaveText(
    'Your session has ended. Please sign in again.',
  );
});
