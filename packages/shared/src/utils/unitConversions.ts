import type { IngredientConversion, SaveComponent, UnitSystem } from '../types'
import { decimalSeparatorFor, formatQuantity } from './ingredientScaling'

type ConversionMode = Exclude<UnitSystem, 'original'>

const COARSE_UNITS = new Set(['g', 'ml'])

export const resolveUnitMode = (setting: string | undefined | null, showOriginal: boolean): UnitSystem => {
  if (showOriginal || setting === 'original') return 'original'

  return setting === 'imperial' ? 'imperial' : 'metric'
}

export const getVariantIngredients = (component: SaveComponent, mode: string): string[] => {
  if (mode === 'original') return component.ingredients

  return mode === 'imperial'
    ? component.imperial_ingredients ?? component.ingredients
    : component.metric_ingredients ?? component.ingredients
}

export const getVariantSteps = (component: SaveComponent, mode: string): string[] => {
  if (mode === 'original') return component.steps

  return mode === 'imperial'
    ? component.imperial_steps ?? component.steps
    : component.metric_steps ?? component.steps
}

// `showingOriginal` (original units on screen) adds the "≈" chips for lines whose recipe stated its own metric amount.
export const getIngredientConversions = (
  component: SaveComponent,
  setting: string | undefined | null,
  showingOriginal = false,
): (IngredientConversion | null)[] => {
  let base: (IngredientConversion | null)[] = []
  if (setting === 'imperial') base = component.imperial_ingredient_conversions ?? []
  else if (setting === 'metric') base = component.metric_ingredient_conversions ?? []

  const original = showingOriginal ? component.original_ingredient_conversions ?? [] : []
  if (original.length === 0) return base

  return component.ingredients.map((_, index) => base[index] ?? original[index] ?? null)
}

export const hasIngredientConversions = (components: SaveComponent[], setting: string | undefined | null): boolean =>
  components.some((component) => getIngredientConversions(component, setting).some((conversion) => conversion !== null))

// 'recipe': original units are shown and some lines carry the amount the recipe itself stated.
export type ConversionLegendMode = ConversionMode | 'recipe'

export const getConversionLegendMode = (
  components: SaveComponent[],
  setting: string | undefined | null,
  showingOriginal: boolean,
): ConversionLegendMode | null => {
  if (setting === 'original') {
    const hasRecipeAmounts = components.some((component) =>
      (component.original_ingredient_conversions ?? []).some((conversion) => conversion !== null),
    )

    return hasRecipeAmounts ? 'recipe' : null
  }
  if (showingOriginal || !hasIngredientConversions(components, setting)) return null

  return setting === 'imperial' ? 'imperial' : 'metric'
}

// Rounds a g/ml amount the way the "≈" chip shows it: whole numbers under 50, else to the nearest 5.
export const roundCoarseAmount = (value: number): number => {
  const step = value < 50 ? 1 : 5

  return Math.round(value / step) * step
}

export const formatConversionAmount = (qty: number, unit: string, scale: number, locale?: string): string => {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1
  const scaled = qty * safeScale

  if (COARSE_UNITS.has(unit.toLowerCase())) return `${roundCoarseAmount(scaled)} ${unit}`

  return `${formatQuantity(scaled, decimalSeparatorFor(locale))} ${unit}`
}

// "3-4 cup" for a range, "3 cup" otherwise. Ends that round to the same amount collapse into one.
const formatAmountRange = (
  qty: number,
  max: number | undefined,
  unit: string,
  scale: number,
  locale?: string
): string => {
  const low = formatConversionAmount(qty, unit, scale, locale)
  if (max === undefined) return low
  const high = formatConversionAmount(max, unit, scale, locale)
  if (high === low) return low

  return `${low.slice(0, -(unit.length + 1))}-${high}`
}

export const formatOriginalAmount = (conversion: IngredientConversion, scale: number, locale?: string): string =>
  formatAmountRange(conversion.original_qty, conversion.original_qty_max, conversion.original_unit, scale, locale)

export const formatConvertedAmount = (conversion: IngredientConversion, scale: number, locale?: string): string =>
  formatAmountRange(conversion.converted_qty, conversion.converted_qty_max, conversion.converted_unit, scale, locale)

export const getConversionNoteKey = (conversion: IngredientConversion, mode: ConversionMode): string => {
  if (conversion.source === 'recipe') return 'conversion.fromRecipe'

  const us = mode === 'imperial'

  switch (conversion.kind) {
    case 'density':
      return 'conversion.noteDensity'
    case 'weight':
      return us ? 'conversion.noteWeightUs' : 'conversion.noteWeightMetric'
    case 'length':
      return us ? 'conversion.noteLengthUs' : 'conversion.noteLengthMetric'
    case 'volume':
      if (us) return 'conversion.noteVolumeUs'
      if (conversion.cup_ml === 250) return 'conversion.noteVolumeMetricCup250'

      return conversion.cup_ml ? 'conversion.noteVolumeMetricCupUs' : 'conversion.noteVolumeMetric'
  }
}
