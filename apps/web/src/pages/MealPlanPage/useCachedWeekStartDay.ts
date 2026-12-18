import { useQueryClient } from '@tanstack/react-query'
import type { UserPreferences } from '@carrot/shared/types'

/**
 * The first weekday from the cached preferences, or null when they are not cached (yet). Never
 * fetches: placeholders use it to draw real dates when they can and blocks when they cannot.
 */
export const useCachedWeekStartDay = (fallback: number): number | null => {
  const preferences = useQueryClient().getQueryData<UserPreferences>([
    'preferences',
  ])

  return preferences ? (preferences.week_start_day ?? fallback) : null
}
