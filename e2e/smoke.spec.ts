// Smoke journey (T004) — proves the Playwright↔Vite wiring works. Real
// journeys (one per user story) land in T014+.
import { expect, test } from '@playwright/test';

test('app boots', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Orders/);
  await expect(page.locator('main')).toBeVisible();
});
