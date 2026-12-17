import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['tests/taxonomy/**/*.test.ts', 'tests/i18n/**/*.test.ts', 'tests/analytics/**/*.test.ts', 'tests/browse/**/*.test.ts', 'tests/allergens/**/*.test.ts', 'tests/api/**/*.test.ts', 'tests/shopping/**/*.test.ts', 'tests/importProgress.test.ts', 'tests/ingredientQuantity.test.ts', 'tests/unitConversions.test.ts', 'tests/statedEquivalents.test.ts', 'tests/safeHttpUrl.test.ts', 'tests/liveStream.test.ts', 'tests/preferences/**/*.test.ts'] },
})
