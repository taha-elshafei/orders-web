import { defineConfig } from '@playwright/test';

// Playwright E2E (T004) — journeys run against the REAL Orders API
// (constitution V). Prerequisites per specs/001-auth-screens/quickstart.md:
//   1. Orders API dev server on http://localhost:3000 (console mail prints
//      verification/reset links for the E2E setup to read)
//   2. `npm run dev` here (Playwright starts/reuses it automatically below)
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
});
