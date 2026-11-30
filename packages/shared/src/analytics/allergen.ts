import { analytics } from './analytics'

const seenThisSession = new Set<string>()

export const trackAllergenCheckingSeen = (recipeId: string, scope: 'recipe' | 'line') => {
  const key = `${scope}:${recipeId}`
  if (seenThisSession.has(key)) return

  seenThisSession.add(key)
  analytics.track('allergen_checking_seen', { scope })
}
