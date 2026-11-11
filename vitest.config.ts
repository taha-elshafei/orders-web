import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Vitest + React Testing Library (T003). jsdom environment; tests colocated
// with sources (constitution IV). HTTP is stubbed at the module boundary in
// component tests — real-network checks live in Playwright E2E (Principle V).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './tests/setup.ts',
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    // Setup phase has no tests yet; stories add them (constitution IV).
    passWithNoTests: true,
  },
});
