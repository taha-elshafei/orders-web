/**
 * Catalog browsing journey (T036) — the quickstart walkthrough end-to-end in
 * a REAL browser against the REAL Orders API (constitution V): signed-out
 * browse → open restaurant → grouped menu → search (results + no-results) →
 * dish details. Catalog is public (FR-003) — no sign-in anywhere here.
 * Edge cases: unknown restaurant/dish ids → friendly not-found states
 * (quickstart step 5). Prerequisite: Orders API dev server on :3000; the
 * catalog seed (idempotent, fixed UUIDs) is (re-)applied in beforeAll.
 */
import { execSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

const ORDERS_REPO = process.env.ORDERS_REPO ?? 'D:/Projects/Orders';
const EGYPTIAN_ID = '11111111-1111-4111-8111-111111111111'; // El Shafei Kitchen
const ITALIAN_ID = '22222222-2222-4222-8222-222222222222'; // Trattoria Cairo
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

test.beforeAll(() => {
  // Deterministic dev data for the journey — the seed upserts by fixed id,
  // so re-running before every suite is always safe (research R3).
  // Plain `npm` so it resolves on Linux CI too (Windows cmd finds npm.cmd).
  execSync('npm run seed:catalog', { cwd: ORDERS_REPO, stdio: 'inherit' });
});

test('browse → menu → search → dish details (signed-out, quickstart steps 1–4)', async ({
  page,
}) => {
  await test.step('browse: both seeded restaurants appear signed-out (step 1)', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'El Shafei Kitchen' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Trattoria Cairo' })).toBeVisible();
    await expect(page.getByTestId(`restaurant-card-${EGYPTIAN_ID}`)).toContainText(
      'Homestyle Egyptian plates from local kitchens.',
    );
    await expect(page.getByTestId(`restaurant-card-${ITALIAN_ID}`)).toContainText('Italian');
  });

  await test.step('menu: grouped categories, EGP price, unavailable badge (step 2)', async () => {
    await page.getByRole('link', { name: /El Shafei Kitchen/ }).click();
    await expect(page.getByRole('heading', { name: 'El Shafei Kitchen' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Starters' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Main Dishes' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Drinks' })).toBeVisible();
    const koshary = page.getByRole('link', { name: 'Koshary Plate' });
    await expect(koshary).toBeVisible();
    await expect(page.getByTestId('restaurant-menu')).toContainText('EGP 55.00');
    // Unavailable item is VISIBLE but marked (FR-005).
    const vineLeaves = page.getByRole('link', { name: 'Stuffed Vine Leaves' });
    await expect(vineLeaves).toBeVisible();
    await expect(page.getByTestId('restaurant-menu')).toContainText('Unavailable');
  });

  await test.step('search: dish name hit shows the serving restaurant + chip (step 3a)', async () => {
    await page.getByRole('link', { name: '← All restaurants' }).click();
    await expect(page.getByRole('heading', { name: 'Trattoria Cairo' })).toBeVisible();

    await page.getByRole('searchbox', { name: 'Search restaurants or dishes' }).fill('pizza');
    await page.getByRole('button', { name: 'Search' }).click();

    await expect(page).toHaveURL(/\/?q=pizza$/);
    const trattoria = page.getByTestId(`restaurant-card-${ITALIAN_ID}`);
    await expect(trattoria).toBeVisible();
    await expect(trattoria).toContainText('Matched dishes:');
    await expect(trattoria).toContainText('Margherita Pizza');
    await expect(page.getByTestId(`restaurant-card-${EGYPTIAN_ID}`)).toHaveCount(0);
  });

  await test.step('search: no results is friendly, never an error (step 3b, FR-009)', async () => {
    await page.getByRole('searchbox', { name: 'Search restaurants or dishes' }).fill('zzzzz');
    await page.getByRole('button', { name: 'Search' }).click();

    await expect(page.getByTestId('search-no-results')).toBeVisible();
    await expect(page).toHaveURL(/\/?q=zzzzz$/);
  });

  await test.step('search: empty term restores browse-all (spec edge case)', async () => {
    await page.getByRole('searchbox', { name: 'Search restaurants or dishes' }).fill('');
    await page.getByRole('button', { name: 'Search' }).click();

    await expect(page.getByRole('heading', { name: 'El Shafei Kitchen' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Trattoria Cairo' })).toBeVisible();
    await expect(page).not.toHaveURL(/q=/);
  });

  await test.step('dish details: full details with the parent restaurant (step 4)', async () => {
    await page.getByTestId(`restaurant-card-${EGYPTIAN_ID}`).click();
    await page.getByRole('link', { name: 'Koshary Plate' }).click();

    await expect(page.getByRole('heading', { name: 'Koshary Plate' })).toBeVisible();
    await expect(page.getByTestId('dish-description')).toContainText(
      'Rice, lentils, pasta, crispy onions, tomato sauce.',
    );
    await expect(page.getByTestId('dish-price')).toHaveText('EGP 55.00');
    await expect(page.getByTestId('dish-restaurant-name')).toHaveText('El Shafei Kitchen');
    // Back to the menu it came from.
    await page.getByTestId('dish-restaurant-link').click();
    await expect(page.getByRole('heading', { name: 'El Shafei Kitchen' })).toBeVisible();
  });
});

test('unknown ids get friendly not-found states, never raw errors (quickstart step 5)', async ({
  page,
}) => {
  await page.goto(`/restaurants/${UNKNOWN_ID}`);
  await expect(page.getByTestId('menu-not-found')).toContainText(/restaurant not found/i);

  await page.goto(`/restaurants/${EGYPTIAN_ID}/dishes/${UNKNOWN_ID}`);
  await expect(page.getByTestId('dish-not-found')).toContainText(/dish not found/i);

  // The escapes lead somewhere useful — back to the live catalog.
  await page.getByRole('link', { name: 'Browse other restaurants' }).click();
  await expect(page.getByRole('heading', { name: 'El Shafei Kitchen' })).toBeVisible();
});
