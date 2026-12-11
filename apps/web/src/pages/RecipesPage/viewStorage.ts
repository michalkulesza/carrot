export type RecipesView = 'list' | 'grid'

const VIEW_STORAGE_KEY = 'carrot.recipes.view'

export const readStoredView = (): RecipesView => {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === 'grid' ? 'grid' : 'list'
  } catch {
    return 'list'
  }
}

export const writeStoredView = (view: RecipesView) => {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, view)
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for the session.
  }
}
