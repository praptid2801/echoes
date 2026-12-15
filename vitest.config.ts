import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/server/test/**/*.test.ts', 'apps/screen/test/**/*.test.ts', 'apps/room/test/**/*.test.ts'],
    testTimeout: 20000,
  },
});
