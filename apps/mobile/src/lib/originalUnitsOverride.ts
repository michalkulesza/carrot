import { useSyncExternalStore } from 'react'

const overriddenRecipeIds = new Set<string>()
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((listener) => listener())

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export const useShowOriginalUnits = (recipeId: string) =>
  useSyncExternalStore(subscribe, () => overriddenRecipeIds.has(recipeId))

export const toggleShowOriginalUnits = (recipeId: string) => {
  if (overriddenRecipeIds.has(recipeId)) overriddenRecipeIds.delete(recipeId)
  else overriddenRecipeIds.add(recipeId)

  emit()
}

export const clearShowOriginalUnits = (recipeId: string) => {
  if (overriddenRecipeIds.delete(recipeId)) emit()
}
