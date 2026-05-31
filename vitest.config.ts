import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['bench/**/*.test.ts', 'baselines/**/*.test.ts'],
    exclude: ['node_modules/**', 'dist/**'],
    // node:test syntax from the legacy file is not picked up — vitest only.
    testTimeout: 10_000,
  },
});
