// ESLint flat config (T002) — typescript-eslint, type-checked across the
// whole project (src, e2e, tests, scripts, configs) per the constitution.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Async correctness — every floating promise is a potential "dead
      // screen" (constitution VI: every failure has a path).
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      // Prefer concise, strict-safe checks.
      '@typescript-eslint/prefer-nullish-coalescing': 'warn',
    },
  },
);
