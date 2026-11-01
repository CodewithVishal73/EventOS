import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    setupFiles: ['./tests/helpers/test-env.js'],
    hookTimeout: 300000, // 5 minutes for binary download on first run
    testTimeout: 60000,
    fileParallelism: false, // Run test suites sequentially so MongoMemoryServer binary is downloaded once
    globals: true,
  },
});

