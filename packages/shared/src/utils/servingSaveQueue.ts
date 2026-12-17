interface PendingServings {
  recipeId: string
  servings: number
}

interface ServingSaveQueueOptions {
  save: (recipeId: string, servings: number) => Promise<unknown>
  onSaved: (recipeId: string, result: unknown) => void
  /** Only called for the latest request of a recipe that has not been cleared meanwhile. */
  onFailed: (recipeId: string, error: unknown) => void
}

/**
 * Saves serving overrides one request at a time, coalescing rapid taps to the newest value.
 * Pending work is keyed by recipe: `clear()` drops it when the recipe changes.
 */
export const createServingSaveQueue = ({ save, onSaved, onFailed }: ServingSaveQueueOptions) => {
  let pending: PendingServings | null = null
  let isSaving = false

  const flush = async () => {
    if (isSaving) return
    isSaving = true
    try {
      while (pending) {
        const current = pending
        try {
          const result = await save(current.recipeId, current.servings)
          onSaved(current.recipeId, result)
          if (pending === current) pending = null
        } catch (error) {
          // A newer request supersedes this failure.
          if (pending !== current) continue
          pending = null
          onFailed(current.recipeId, error)
        }
      }
    } finally {
      isSaving = false
    }
  }

  return {
    request: (recipeId: string, servings: number) => {
      pending = { recipeId, servings }
      void flush()
    },
    clear: () => {
      pending = null
    },
    hasPendingFor: (recipeId: string | undefined) => pending !== null && pending.recipeId === recipeId,
  }
}
