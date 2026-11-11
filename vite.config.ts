import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Vite dev server on :5173 (the origin the Orders API's CORS allows).
// VITE_API_URL (default http://localhost:3000) points at the Orders API —
// see specs/001-auth-screens/contracts/api-client.md.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    watch: {
      // Playwright writes trace/report files here mid-run; watching them
      // crashes the dev server on Windows (EBUSY) — they are build artifacts.
      ignored: ['**/playwright-report/**', '**/test-results/**'],
    },
  },
});
