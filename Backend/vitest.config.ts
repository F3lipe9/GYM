import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // One in-memory MongoDB shared by all files, so run them one after another.
    fileParallelism: false,
    // The first run downloads a mongod binary.
    hookTimeout: 600_000,
    testTimeout: 30_000,
  },
})
