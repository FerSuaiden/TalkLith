import { defineConfig } from 'vitest/config';
import path from 'node:path';
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname) } },
  test: {
    include: process.env.RUN_INTEGRATION ? ['tests/integration.test.ts', 'tests/billing.test.ts'] : ['tests/**/*.test.ts'],
    exclude: process.env.RUN_INTEGRATION ? [] : ['tests/integration.test.ts', 'tests/billing.test.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
