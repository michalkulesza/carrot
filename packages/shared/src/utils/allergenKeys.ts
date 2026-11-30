import type { AllergenFlag } from '../types'

// EU-14 allergens plus common intolerances. Must stay in sync with
// ALLERGENS in services/api/src/api/constants.py, which the backend checks
// every recipe against in full.
export const ALLERGEN_KEYS = [
  'gluten',
  'crustaceans',
  'tree nuts',
  'celery',
  'mustard',
  'sulphites',
  'lupin',
  'molluscs',
  'eggs',
  'fish',
  'peanuts',
  'soybeans',
  'milk',
  'sesame',
]

export const INTOLERANCE_KEYS = [
  'lactose',
  'ncgs',
  'fructose',
  'histamine',
  'fodmap',
  'caffeine',
  'sulphite-sensitivity',
  'sorbitol',
  'salicylates',
  'msg',
]

export const normalizeAllergenKey = (key: string) => key.replace(/[- ]/g, '_')

export type AllergenNamespace = 'allergens' | 'intolerances'

export const allergenShortLabel = (
  t: (key: string, options?: Record<string, unknown>) => string,
  namespace: AllergenNamespace,
  key: string,
) => {
  const longKey = `${namespace}.${normalizeAllergenKey(key)}`
  return t(`${longKey}_short`, { defaultValue: t(longKey, { defaultValue: key }) })
}

export const matchesActiveAllergen = (
  allergen: string | null | undefined,
  activeAllergens: string[]
) =>
  !!allergen &&
  activeAllergens.some((active) => {
    const flagged = allergen.toLowerCase()
    const wanted = active.toLowerCase()

    return (
      flagged === wanted || flagged.includes(wanted) || wanted.includes(flagged)
    )
  })

const flagAllergenKeys = (flag: AllergenFlag | null | undefined): string[] =>
  flag?.allergens ?? (flag?.allergen ? [flag.allergen] : [])

export const matchedAllergens = (
  flag: AllergenFlag | null | undefined,
  activeAllergens: string[]
): string[] =>
  flagAllergenKeys(flag).filter((allergen) =>
    matchesActiveAllergen(allergen, activeAllergens)
  )

export const isAllergenUnchecked = (flag: AllergenFlag | null | undefined) =>
  flag?.allergens == null && !flag?.allergen

export const isAllergenActive = (
  flag: AllergenFlag | null | undefined,
  activeAllergens: string[]
) => matchedAllergens(flag, activeAllergens).length > 0

// A resolved linked recipe is the source of truth for its ingredient's allergens,
// so the line's own flag is dropped unless the user already applied its substitute.
export const effectiveAllergenFlag = <T extends AllergenFlag>(
  flag: T | null | undefined
): T | null | undefined =>
  flag && flag.linked_allergens != null && !flag.substitute_applied
    ? { ...flag, allergen: null, allergens: null, substitute: null }
    : flag

export const flagAllergens = (
  flag: AllergenFlag | null | undefined
): string[] => {
  const effective = effectiveAllergenFlag(flag)
  if (!effective || effective.substitute_applied) return []

  return effective.linked_allergens ?? flagAllergenKeys(effective)
}
