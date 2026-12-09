import { describe, expect, it } from 'vitest'
import type { StatedEquivalent } from '../src/types'
import {
  formatStatedEquivalentLine,
  isSameIngredientCore,
  isVolumeUnit,
  previewWithStatedEquivalent,
  rescaleStatedEquivalent,
  updateStatedEquivalent,
} from '../src/utils/statedEquivalents'

const cupMl: StatedEquivalent = { per_unit: 'cup', amount: 120, unit: 'ml' }
const butter = { qty: '1/2', unit: 'cup', name: 'butter' }
const translateUnit = (unit: string) => unit

describe('rescaleStatedEquivalent', () => {
  it('rescales between volume units', () => {
    expect(rescaleStatedEquivalent(cupMl, 'tbsp')).toEqual({ per_unit: 'tbsp', amount: 7.501, unit: 'ml' })
    expect(rescaleStatedEquivalent(cupMl, 'tsp')?.amount).toBeCloseTo(2.501, 2)
    expect(rescaleStatedEquivalent(cupMl, 'cup')).toEqual(cupMl)
  })

  it('rescales to litres and centilitres', () => {
    expect(rescaleStatedEquivalent(cupMl, 'l')?.amount).toBeCloseTo(507.2, 1)
    expect(rescaleStatedEquivalent(cupMl, 'l')?.per_unit).toBe('l')
    expect(rescaleStatedEquivalent(cupMl, 'cl')?.amount).toBeCloseTo(5.072, 2)
    expect(rescaleStatedEquivalent(cupMl, 'cl')?.per_unit).toBe('cl')
  })

  it('uses the recipe cup size', () => {
    expect(rescaleStatedEquivalent({ per_unit: 'cup', amount: 125, unit: 'g' }, 'ml', 250)?.amount).toBe(0.5)
  })

  it('recognises floz as a volume unit', () => {
    expect(isVolumeUnit('floz')).toBe(true)
    expect(isVolumeUnit('fl oz')).toBe(true)
    expect(rescaleStatedEquivalent(cupMl, 'floz')?.amount).toBeCloseTo((120 * 29.57) / 236.6, 2)
  })

  it('returns null for non-volume units', () => {
    expect(rescaleStatedEquivalent(cupMl, 'g')).toBeNull()
    expect(rescaleStatedEquivalent({ per_unit: 'piece', amount: 50, unit: 'g' }, 'cup')).toBeNull()
  })
})

describe('isSameIngredientCore', () => {
  it('ignores descriptors, case, punctuation and plurals', () => {
    expect(isSameIngredientCore('butter', 'unsalted butter')).toBe(true)
    expect(isSameIngredientCore('Butter, melted', 'butter')).toBe(true)
    expect(isSameIngredientCore('tomato', 'fresh tomatoes')).toBe(true)
  })

  it('treats a partly typed word as the same', () => {
    expect(isSameIngredientCore('butter', 'but')).toBe(true)
    expect(isSameIngredientCore('butter', '')).toBe(true)
  })

  it('detects a different ingredient', () => {
    expect(isSameIngredientCore('butter', 'olive oil')).toBe(false)
    expect(isSameIngredientCore('butter', 'oil')).toBe(false)
  })
})

describe('updateStatedEquivalent', () => {
  it('keeps the ratio when the amount changes', () => {
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, qty: '3/4' })).toEqual(cupMl)
  })

  it('rescales within volume and drops for another kind', () => {
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, unit: 'tbsp' })).toEqual({
      per_unit: 'tbsp',
      amount: 7.501,
      unit: 'ml',
    })
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, unit: 'g' })).toBeNull()
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, unit: '' })).toBeNull()
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, unit: 'piece' })).toBeNull()
  })

  it('rescales a cup ratio to litres and drops it for grams', () => {
    const toLitres = updateStatedEquivalent(cupMl, butter, { ...butter, unit: 'l' })
    expect(toLitres?.per_unit).toBe('l')
    expect(toLitres?.amount).toBeCloseTo(507.2, 1)
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, unit: 'g' })).toBeNull()
  })

  it('keeps for a refined name and drops for a different one', () => {
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, name: 'unsalted butter' })).toEqual(cupMl)
    expect(updateStatedEquivalent(cupMl, butter, { ...butter, name: 'olive oil' })).toBeNull()
  })

  it('stays null without an equivalent', () => {
    expect(updateStatedEquivalent(null, butter, { ...butter, qty: '1' })).toBeNull()
  })
})

describe('previewWithStatedEquivalent', () => {
  it('computes the metric line from the stated ratio', () => {
    const preview = previewWithStatedEquivalent(cupMl, butter)
    expect(preview?.line).toBe('60 ml butter')
    expect(preview?.conversion).toMatchObject({ converted_qty: 60, converted_unit: 'ml', source: 'recipe', original_qty: 0.5 })
    expect(previewWithStatedEquivalent(cupMl, { ...butter, qty: '3/4' })?.line).toBe('90 ml butter')
  })

  it('rescales for another volume unit', () => {
    expect(previewWithStatedEquivalent(cupMl, { qty: '2', unit: 'tbsp', name: 'butter' })?.line).toBe('15 ml butter')
  })

  it('uses density kind for grams and returns null when it cannot apply', () => {
    const grams = { per_unit: 'cup', amount: 120, unit: 'g' as const }
    expect(previewWithStatedEquivalent(grams, { qty: '1', unit: 'cup', name: 'flour' })?.conversion.kind).toBe('density')
    expect(previewWithStatedEquivalent(cupMl, { ...butter, qty: '1/' })).toBeNull()
    expect(previewWithStatedEquivalent(cupMl, { ...butter, unit: 'g' })).toBeNull()
  })
})

describe('formatStatedEquivalentLine', () => {
  const params = { label: 'From recipe', equivalent: cupMl, translateUnit }

  it('formats the line for the edited amount', () => {
    expect(formatStatedEquivalentLine({ ...params, ingredient: butter })).toBe('From recipe: ½ cup = 60 ml')
    expect(formatStatedEquivalentLine({ ...params, ingredient: { ...butter, qty: '3/4' } })).toBe('From recipe: ¾ cup = 90 ml')
  })

  it('falls back to the ratio per one unit', () => {
    expect(formatStatedEquivalentLine({ ...params, ingredient: { ...butter, qty: '' } })).toBe('From recipe: 1 cup = 120 ml')
  })
})
