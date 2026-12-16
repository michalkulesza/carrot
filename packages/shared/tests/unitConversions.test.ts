import { describe, expect, it } from 'vitest'
import type { IngredientConversion, SaveComponent } from '../src/types'
import {
  formatConversionAmount,
  formatConvertedAmount,
  formatOriginalAmount,
  getConversionLegendMode,
  getConversionNoteKey,
  getIngredientConversions,
  getVariantIngredients,
  getVariantSteps,
  hasIngredientConversions,
  resolveUnitMode,
} from '../src/utils/unitConversions'

const conversion = (overrides: Partial<IngredientConversion> = {}): IngredientConversion => ({
  original_qty: 1,
  original_unit: 'cup',
  converted_qty: 240,
  converted_unit: 'ml',
  kind: 'volume',
  cup_ml: 236.6,
  ...overrides,
})

const component: SaveComponent = {
  name: '',
  yield_note: '',
  ingredients: ['1 cup flour'],
  steps: ['mix'],
  metric_ingredients: ['125 g flour'],
  metric_steps: ['mix m'],
  metric_ingredient_conversions: [conversion()],
  imperial_ingredient_conversions: [null],
}

describe('range amounts', () => {
  const range = conversion({ original_qty: 3, original_qty_max: 4, converted_qty: 375, converted_qty_max: 500, converted_unit: 'g' })

  it('shows and scales both ends', () => {
    expect(formatOriginalAmount(range, 1)).toBe('3-4 cup')
    expect(formatConvertedAmount(range, 1)).toBe('375-500 g')
    expect(formatConvertedAmount(range, 2)).toBe('750-1000 g')
  })

  it('shows one amount without an upper end or when both ends round to the same', () => {
    expect(formatOriginalAmount(conversion(), 1)).toBe('1 cup')
    expect(formatConvertedAmount({ ...range, converted_qty: 101, converted_qty_max: 102 }, 1)).toBe('100 g')
  })
})

describe('resolveUnitMode', () => {
  it('resolves settings', () => {
    expect(resolveUnitMode('imperial', false)).toBe('imperial')
    expect(resolveUnitMode('metric', false)).toBe('metric')
    expect(resolveUnitMode(undefined, false)).toBe('metric')
    expect(resolveUnitMode('original', false)).toBe('original')
    expect(resolveUnitMode('imperial', true)).toBe('original')
  })
})

describe('variants', () => {
  it('picks and falls back', () => {
    expect(getVariantIngredients(component, 'original')).toEqual(['1 cup flour'])
    expect(getVariantIngredients(component, 'metric')).toEqual(['125 g flour'])
    expect(getVariantIngredients(component, 'imperial')).toEqual(['1 cup flour'])
    expect(getVariantSteps(component, 'metric')).toEqual(['mix m'])
    expect(getVariantSteps(component, 'imperial')).toEqual(['mix'])
  })
})

describe('conversions', () => {
  it('reads metadata for the setting', () => {
    expect(getIngredientConversions(component, 'metric')).toHaveLength(1)
    expect(getIngredientConversions(component, 'original')).toEqual([])
    expect(getIngredientConversions({ ...component, metric_ingredient_conversions: undefined }, 'metric')).toEqual([])
    expect(hasIngredientConversions([component], 'metric')).toBe(true)
    expect(hasIngredientConversions([component], 'imperial')).toBe(false)
  })

  it('formats scaled amounts', () => {
    expect(formatConversionAmount(125, 'g', 2)).toBe('250 g')
    expect(formatConversionAmount(236.6, 'ml', 1)).toBe('235 ml')
    expect(formatConversionAmount(59, 'ml', 1)).toBe('60 ml')
    expect(formatConversionAmount(62.5, 'g', 1)).toBe('65 g')
    expect(formatConversionAmount(47.4, 'g', 1)).toBe('47 g')
    expect(formatConversionAmount(12, 'g', 1.5)).toBe('18 g')
    expect(formatConversionAmount(1, 'cup', 1.5)).toBe('1½ cup')
    expect(formatConversionAmount(14, 'oz', 1)).toBe('14 oz')
  })

  it('maps note keys', () => {
    expect(getConversionNoteKey(conversion({ kind: 'density' }), 'metric')).toBe('conversion.noteDensity')
    expect(getConversionNoteKey(conversion({ kind: 'weight' }), 'imperial')).toBe('conversion.noteWeightUs')
    expect(getConversionNoteKey(conversion({ kind: 'weight' }), 'metric')).toBe('conversion.noteWeightMetric')
    expect(getConversionNoteKey(conversion(), 'imperial')).toBe('conversion.noteVolumeUs')
    expect(getConversionNoteKey(conversion({ cup_ml: 250 }), 'metric')).toBe('conversion.noteVolumeMetricCup250')
    expect(getConversionNoteKey(conversion(), 'metric')).toBe('conversion.noteVolumeMetricCupUs')
    expect(getConversionNoteKey(conversion({ cup_ml: null }), 'metric')).toBe('conversion.noteVolumeMetric')
    expect(getConversionNoteKey(conversion({ kind: 'length' }), 'imperial')).toBe('conversion.noteLengthUs')
    expect(getConversionNoteKey(conversion({ kind: 'length' }), 'metric')).toBe('conversion.noteLengthMetric')
  })
})

describe('original-units conversions', () => {
  const recipeConversion = conversion({ converted_qty: 60, source: 'recipe', cup_ml: null })
  const withOriginal: SaveComponent = {
    ...component,
    ingredients: ['1/2 cup butter', '1 cup flour'],
    metric_ingredient_conversions: [null, conversion()],
    original_ingredient_conversions: [recipeConversion, null],
  }

  it('uses original conversions only when showing original units', () => {
    expect(getIngredientConversions(withOriginal, 'original')).toEqual([])
    expect(getIngredientConversions(withOriginal, 'original', true)).toEqual([recipeConversion, null])
    expect(getIngredientConversions(withOriginal, 'metric', true)).toEqual([recipeConversion, conversion()])
  })

  it('shows the recipe legend for the original setting', () => {
    expect(getConversionLegendMode([withOriginal], 'original', true)).toBe('recipe')
    expect(getConversionLegendMode([component], 'original', true)).toBeNull()
  })

  it('explains a recipe conversion with the from-recipe note', () => {
    expect(getConversionNoteKey(recipeConversion, 'metric')).toBe('conversion.fromRecipe')
  })
})
