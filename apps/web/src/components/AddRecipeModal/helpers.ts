import type { RecipeSaveRequest } from '../../api/client'
import type { ImportMode } from './importSources'

export const buildBlankRecipePayload = (title: string): RecipeSaveRequest => ({
  title,
  servings: null,
  total_time_minutes: null,
  kcal_per_serving: null,
  protein_per_serving: null,
  fat_per_serving: null,
  carbs_per_serving: null,
  thumbnail_url: null,
  creator_handle: null,
  source_url: null,
  components: [],
})

export const readClipboard = async () => {
  try {
    return (await navigator.clipboard.readText()).trim()
  } catch {
    return null /* permission denied */
  }
}

export const getCanSubmit = (
  mode: ImportMode,
  url: string,
  text: string,
  photo: File | null
) => {
  if (mode === 'url') return url.trim().length > 0
  if (mode === 'text') return text.trim().length > 0

  return photo !== null
}

export const toAnalyticsKind = (mode: ImportMode) =>
  mode === 'image' ? 'photo' : mode
