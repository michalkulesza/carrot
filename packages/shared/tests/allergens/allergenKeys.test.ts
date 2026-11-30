import { describe, expect, it } from 'vitest'
import type { AllergenFlag } from '../../src/types'
import { effectiveAllergenFlag, flagAllergens, isAllergenUnchecked, matchedAllergens } from '../../src/utils/allergenKeys'

const flag = (overrides: Partial<AllergenFlag>): AllergenFlag => ({
  allergen: null,
  substitute: null,
  substitute_applied: false,
  original_display: null,
  ...overrides,
})

describe('matchedAllergens', () => {
  it('intersects the stored allergens with the viewer set', () => {
    expect(matchedAllergens(flag({ allergens: ['gluten', 'milk'] }), ['milk'])).toEqual(['milk'])
  })

  it('falls back to the legacy single allergen when allergens is null', () => {
    expect(matchedAllergens(flag({ allergen: 'gluten', allergens: null }), ['gluten'])).toEqual(['gluten'])
  })

  it('prefers allergens over the legacy field', () => {
    expect(matchedAllergens(flag({ allergen: 'gluten', allergens: ['milk'] }), ['gluten'])).toEqual([])
  })
})

describe('isAllergenUnchecked', () => {
  it('is true only when neither field carries a result', () => {
    expect(isAllergenUnchecked(flag({ allergens: null }))).toBe(true)
    expect(isAllergenUnchecked(flag({ allergens: [] }))).toBe(false)
    expect(isAllergenUnchecked(flag({ allergen: 'milk' }))).toBe(false)
    expect(isAllergenUnchecked(undefined)).toBe(true)
  })
})

describe('flagAllergens', () => {
  it('returns every stored allergen and none once a substitute is applied', () => {
    expect(flagAllergens(flag({ allergens: ['gluten', 'milk'] }))).toEqual(['gluten', 'milk'])
    expect(flagAllergens(flag({ allergens: ['gluten'], substitute_applied: true }))).toEqual([])
  })
})

describe('effectiveAllergenFlag', () => {
  it('lets a resolved linked recipe replace the line allergens', () => {
    const linked = flag({ allergens: ['gluten'], linked_allergens: ['milk', 'eggs'] })

    expect(effectiveAllergenFlag(linked)?.allergens).toBeNull()
    expect(flagAllergens(linked)).toEqual(['milk', 'eggs'])
    expect(matchedAllergens(effectiveAllergenFlag(linked), ['milk', 'gluten'])).toEqual([])
  })

  it('keeps the line allergens while a substitution is applied', () => {
    const swapped = flag({ allergens: ['gluten'], linked_allergens: ['milk'], substitute_applied: true })

    expect(effectiveAllergenFlag(swapped)).toBe(swapped)
    expect(flagAllergens(swapped)).toEqual([])
  })
})
