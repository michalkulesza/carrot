// Browser storage holding per-user data. Wiped on logout / 401 so the next person on a shared
// browser doesn't inherit it. Theme, language, consent and "get the app" prefs are device-level
// and intentionally stay. Keep in sync with the modules that write these keys.
const USER_STORAGE_KEYS = [
  'pk-timers', // TimerContext
  'wakelock-timers', // TimerContext
  'wakelock-default', // CookingModeContext
  'cook-mode-ingredient-rail', // RecipeDetailModal/helpers
  'carrot.recipes.view', // RecipesPage/viewStorage
  'shopping.collapsedAisles', // ShoppingListPage/useAisleCollapse
] as const

const USER_STORAGE_PREFIXES = ['cook-mode:'] as const

export const USER_DATA_CLEARED_EVENT = 'carrot:user-data-cleared'

export const clearUserStorage = () => {
  try {
    const doomed: string[] = [...USER_STORAGE_KEYS]
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && USER_STORAGE_PREFIXES.some((p) => key.startsWith(p))) {
        doomed.push(key)
      }
    }
    doomed.forEach((key) => localStorage.removeItem(key))
  } catch {
    // Storage unavailable (private mode / blocked): nothing to clear.
  }
  // Tells in-memory holders (running timers) to drop their state too.
  window.dispatchEvent(new Event(USER_DATA_CLEARED_EVENT))
}
