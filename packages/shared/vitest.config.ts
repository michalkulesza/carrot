import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['tests/taxonomy/**/*.test.ts', 'tests/analytics/**/*.test.ts', 'tests/browse/**/*.test.ts'] },
})
