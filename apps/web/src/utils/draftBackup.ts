import type { EditState } from '../components/RecipeDetailModal/helpers'
import { safeGetJSON, safeRemove, safeSetJSON } from './safeStorage'

interface DraftBackup {
  editVersion: number | null
  draft: EditState
}

const key = (userId: string, recipeId: string) =>
  `carrot.draft:${userId}:${recipeId}`

const isDraftBackup = (value: unknown): value is DraftBackup => {
  if (typeof value !== 'object' || value === null) return false
  const { draft, editVersion } = value as Partial<DraftBackup>
  if (editVersion !== null && typeof editVersion !== 'number') return false

  return (
    typeof draft === 'object' &&
    draft !== null &&
    typeof draft.title === 'string' &&
    Array.isArray(draft.components)
  )
}

export const saveDraftBackup = (
  userId: string,
  recipeId: string,
  backup: DraftBackup
) => safeSetJSON(key(userId, recipeId), backup, 'session')

export const loadDraftBackup = (userId: string, recipeId: string) =>
  safeGetJSON(key(userId, recipeId), isDraftBackup, 'session')

export const clearDraftBackup = (userId: string, recipeId: string) =>
  safeRemove(key(userId, recipeId), 'session')
