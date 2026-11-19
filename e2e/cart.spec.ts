/**
 * Cart & ordering journey (T036) — the quickstart's US1→US4 path in a REAL
 * browser against the REAL Orders API (constitution V):
 *   add → badge → cart adjust → COD checkout → confirmation → history
 * plus the two guards the spec calls out: signed-out deep links redirect
 * (never error screens, FR-009) and an unavailable dish blocks checkout with
 * a named line + a way back (SC-003). The card leg needs a real Stripe test
 * key, so it self-skips without one (research D10) and only asserts the
 * redirect to the hosted page — completing the payment is the manual
 * quickstart step 10.
 *
 * Prerequisite: Orders API dev server on :3000 (console mail not needed —
 * accounts are seeded straight into the dev DB, bypassing rate limits).
 * Catalog seed is (re-)applied in beforeAll, so runs are idempotent.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { deleteSeedUsers, seedUsers, setDishAvailability } from './helpers/seed.js';

const ORDERS_REPO = process.env.ORDERS_REPO ?? 'D:/Projects/Orders';
const EMAIL_ROOT = 'e2e-s6.';
const RUN_ID = Date.now().toString(36);
const PASSWORD = 'correct-horse-9';
const COD_EMAIL = `${EMAIL_ROOT}cod-${RUN_ID}@test.local`;
const BLOCK_EMAIL = `${EMAIL_ROOT}block-${RUN_ID}@test.local`;
const CARD_EMAIL = `${EMAIL_ROOT}card-${RUN_ID}@test.local`;

const RESTAURANT_ID = '11111111-1111-4111-8111-111111111111'; // El Shafei Kitchen
const KOSHARY_ID = 'bbbbbbbb-0000-4000-8000-000000000003'; // Koshary Plate — EGP 55.00
const KOSHARY_NAME = 'Koshary Plate';
const ADDRESS = '5 Tahrir Square, Cairo';
const PHONE = '+201234567890';

/** True when the API has a Stripe test key configured (card leg gate). */
function stripeConfigured(): boolean {
  const file = `${ORDERS_REPO}/.env`;
  try {
    return /^STRIPE_SECRET_KEY=\S+/m.test(readFileSync(file, 'utf8'));
  } catch {
    return false;
  }
}

test.beforeAll(() => {
  // Deterministic dev data: fixed-id catalog upserts + fresh verified accounts.
  execSync('npm run seed:catalog', { cwd: ORDERS_REPO, stdio: 'inherit' });
});

test.beforeAll(async () => {
  await seedUsers([
    { email: COD_EMAIL, password: PASSWORD, verified: true, active: true },
    { email: BLOCK_EMAIL, password: PASSWORD, verified: true, active: true },
    { email: CARD_EMAIL, password: PASSWORD, verified: true, active: true },
  ]);
});

test.afterAll(async () => {
  await deleteSeedUsers(EMAIL_ROOT);
});

/** Signs a seeded account in through the UI and waits for the header. */
async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('header-user-name')).toContainText('E2E Seed');
}

/** Fills the checkout delivery fields and submits. */
async function submitCheckout(page: Page): Promise<void> {
  await page.getByLabel('Delivery address').fill(ADDRESS);
  await page.getByLabel('Phone number').fill(PHONE);
  await page.getByTestId('checkout-submit').click();
}

test('US1→US4 COD journey: add → badge → cart adjust → checkout → confirmation → history', async ({
  page,
}) => {
  let reference = '';

  await test.step('sign in and add the same dish twice (US1, FR-002)', async () => {
    await signIn(page, COD_EMAIL);
    await page.goto(`/restaurants/${RESTAURANT_ID}`);

    await page.getByTestId(`menu-item-add-${KOSHARY_ID}`).click();
    await expect(page.getByTestId('cart-badge-count')).toHaveText('1');

    await page.getByTestId(`menu-item-add-${KOSHARY_ID}`).click();
    await expect(page.getByTestId('cart-badge-count')).toHaveText('2');
  });

  await test.step('cart shows ONE line with quantity 2 and the summed total (US2, SC-002)', async () => {
    await page.goto('/cart');

    await expect(page.getByTestId(`cart-line-${KOSHARY_ID}`)).toBeVisible();
    await expect(page.getByTestId(`cart-qty-${KOSHARY_ID}`)).toHaveText('2');
    await expect(page.getByTestId('cart-total')).toHaveText('EGP 110.00');
  });

  await test.step('adjusting the quantity recomputes the totals (US2)', async () => {
    await page.getByTestId(`cart-qty-minus-${KOSHARY_ID}`).click();
    await expect(page.getByTestId(`cart-qty-${KOSHARY_ID}`)).toHaveText('1');
    await expect(page.getByTestId('cart-total')).toHaveText('EGP 55.00');

    await page.getByTestId(`cart-qty-plus-${KOSHARY_ID}`).click();
    await expect(page.getByTestId(`cart-qty-${KOSHARY_ID}`)).toHaveText('2');
    await expect(page.getByTestId('cart-total')).toHaveText('EGP 110.00');
  });

  await test.step('COD checkout lands on the confirmation with an ORD- reference (US3)', async () => {
    await page.getByTestId('cart-checkout').click();
    await expect(page.getByTestId('checkout-screen')).toBeVisible();
    await expect(page.getByTestId('checkout-total')).toHaveText('EGP 110.00');

    await submitCheckout(page);

    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId('order-details')).toBeVisible();
    const referenceEl = page.getByTestId('order-reference');
    await expect(referenceEl).toHaveText(/^ORD-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/);
    reference = (await referenceEl.textContent())?.trim() ?? '';
    await expect(page.getByTestId('order-total')).toHaveText('EGP 110.00');
    await expect(page.getByTestId('order-status')).toContainText('placed');
    await expect(page.getByTestId('order-delivery')).toHaveText(ADDRESS);
    await expect(page.getByTestId('order-payment')).toContainText(/cash on delivery/i);

    // The cart was emptied in the same transaction (FR-012).
    await expect(page.getByTestId('cart-badge-count')).toHaveCount(0);
  });

  await test.step('history lists the order most-recent-first and opens its receipt (US4)', async () => {
    await page.getByTestId('header-orders-link').click();
    await expect(page.getByTestId('orders-screen')).toBeVisible();

    const rows = page.getByTestId(/^orders-row-/);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(reference);
    await expect(rows.first()).toContainText('El Shafei Kitchen');
    await expect(rows.first()).toContainText('EGP 110.00');
    await expect(rows.first()).toContainText(/cash on delivery/i);

    await rows.first().getByRole('link', { name: reference }).click();
    await expect(page.getByTestId('order-reference')).toHaveText(reference);
    await expect(page.getByTestId('order-total')).toHaveText('EGP 110.00');
    await page.getByRole('link', { name: 'All orders' }).click();
    await expect(page.getByTestId('orders-screen')).toBeVisible();
  });
});

test('signed-out deep links redirect to sign-in, never error screens (FR-009)', async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();

  for (const path of ['/cart', '/checkout', '/orders']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel('Email')).toBeVisible();
  }

  await context.close();
});

test('an unavailable dish blocks checkout with the named line and a way back (SC-003)', async ({
  page,
}) => {
  try {
    await signIn(page, BLOCK_EMAIL);
    await page.goto(`/restaurants/${RESTAURANT_ID}`);
    await page.getByTestId(`menu-item-add-${KOSHARY_ID}`).click();
    await expect(page.getByTestId('cart-badge-count')).toHaveText('1');

    await page.goto('/checkout');
    await expect(page.getByTestId('checkout-screen')).toBeVisible();

    // The kitchen runs out between adding and paying (the quickstart does
    // the same by hand: UPDATE menu_items SET is_available = false).
    await setDishAvailability(KOSHARY_NAME, false);

    await submitCheckout(page);

    const blocked = page.getByTestId('checkout-blocked');
    await expect(blocked).toBeVisible();
    await expect(blocked).toContainText(`${KOSHARY_NAME} is currently unavailable.`);
    await expect(blocked.getByRole('link', { name: 'Back to cart' })).toHaveAttribute(
      'href',
      '/cart',
    );

    // No order was created by the blocked attempt.
    await page.goto('/orders');
    await expect(page.getByTestId('orders-empty')).toBeVisible();
  } finally {
    // Always restore the seeded catalog for the next suite/run.
    await setDishAvailability(KOSHARY_NAME, true);
  }
});

test('card checkout redirects to the provider (needs STRIPE_SECRET_KEY, D10)', async ({ page }) => {
  test.skip(!stripeConfigured(), 'STRIPE_SECRET_KEY not configured — card leg skipped (D10)');

  await signIn(page, CARD_EMAIL);
  await page.goto(`/restaurants/${RESTAURANT_ID}`);
  await page.getByTestId(`menu-item-add-${KOSHARY_ID}`).click();
  await expect(page.getByTestId('cart-badge-count')).toHaveText('1');

  await page.goto('/checkout');
  await page.getByLabel('Delivery address').fill(ADDRESS);
  await page.getByLabel('Phone number').fill(PHONE);
  await page.getByRole('radio', { name: /card/i }).check();
  await page.getByTestId('checkout-submit').click();

  // The hosted page is Stripe's; paying there is quickstart step 10 (manual).
  await expect(page).toHaveURL(/checkout\.stripe\.com/, { timeout: 15_000 });
});
