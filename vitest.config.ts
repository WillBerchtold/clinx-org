import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Some tests read whole datasets; on a busy machine the usual 5 seconds is too short for them.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
