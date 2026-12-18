import path from 'node:path'
import { defineConfig } from 'vitest/config'

const fromHere = (relative: string) => path.resolve(import.meta.dirname, relative)

export default defineConfig({
  resolve: {
    alias: [
      // One copy for every import, as Metro does: the mobile provider under test would otherwise bring its own.
      { find: /^@tanstack\/react-query$/, replacement: fromHere('../../apps/mobile/node_modules/@tanstack/react-query') },
      { find: /^@carrot\/shared\/(.*)$/, replacement: `${fromHere('src')}/$1` },
    ],
  },
  test: { include: ['tests/taxonomy/**/*.test.ts', 'tests/i18n/**/*.test.ts', 'tests/analytics/**/*.test.ts', 'tests/browse/**/*.test.ts', 'tests/allergens/**/*.test.ts', 'tests/api/**/*.test.ts', 'tests/shopping/**/*.test.ts', 'tests/session/**/*.test.ts', 'tests/importProgress.test.ts', 'tests/ingredientQuantity.test.ts', 'tests/unitConversions.test.ts', 'tests/statedEquivalents.test.ts', 'tests/safeHttpUrl.test.ts', 'tests/liveStream.test.ts', 'tests/preferences/**/*.test.ts', 'tests/households/**/*.test.ts'] },
})
