// Pure: no imports, so node:test can load it (tests/pageTitle.test.cjs).

export const APP_NAME = 'Carrot'
const SEPARATOR = ' \u00B7 '

const SETTINGS_SUBPAGE_KEYS: Record<string, string> = {
  allergies: 'settings.allergiesTitle',
  categories: 'settings.shoppingCategories',
  'my-recipes': 'settings.myRecipes',
  household: 'settings.householdTitle',
}

const STATIC_KEYS: Record<string, string> = {
  '/': 'nav.home',
  '/recipes': 'nav.recipes',
  '/plan': 'nav.mealPlan',
  '/shopping': 'nav.shopping',
  '/login': 'auth.signIn',
  '/register': 'auth.createAccount',
  '/verify': 'auth.verifyTitle',
  '/complete-profile': 'auth.completeProfileTitle',
}

/**
 * Translation keys for a route's title parts, most specific first
 * (`/settings/allergies` gives `['settings.allergiesTitle', 'nav.settings']`).
 * Empty for routes without a title of their own (`/marketing`, unknown paths).
 */
export const getPageTitleKeys = (pathname: string): string[] => {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const staticKey = STATIC_KEYS[path]
  if (staticKey) return [staticKey]

  const [first, second] = path.split('/').filter(Boolean)
  if (first === 'r') return ['a11y.sharedRecipePage']
  if (first === 'settings') {
    const subKey = second ? SETTINGS_SUBPAGE_KEYS[second] : undefined

    return subKey ? [subKey, 'nav.settings'] : ['nav.settings']
  }

  return []
}

/** Joins translated parts and the app name: `Allergies · Settings · Carrot`. */
export const formatDocumentTitle = (parts: readonly string[]): string =>
  [...parts.filter(Boolean), APP_NAME].join(SEPARATOR)
