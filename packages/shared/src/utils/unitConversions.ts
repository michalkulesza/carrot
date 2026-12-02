import type { IngredientConversion, SaveComponent, UnitSystem } from '../types'
import { formatQuantity } from './ingredientScaling'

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

export const getIngredientConversions = (
  component: SaveComponent,
  setting: string | undefined | null,
): (IngredientConversion | null)[] => {
  if (setting === 'imperial') return component.imperial_ingredient_conversions ?? []
  if (setting === 'metric') return component.metric_ingredient_conversions ?? []

  return []
}

export const hasIngredientConversions = (components: SaveComponent[], setting: string | undefined | null): boolean =>
  components.some((component) => getIngredientConversions(component, setting).some((conversion) => conversion !== null))

export const getConversionLegendMode = (
  components: SaveComponent[],
  setting: string | undefined | null,
  showingOriginal: boolean,
): ConversionMode | null => {
  if (showingOriginal || !hasIngredientConversions(components, setting)) return null

  return setting === 'imperial' ? 'imperial' : 'metric'
}

export const formatConversionAmount = (qty: number, unit: string, scale: number): string => {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1
  const scaled = qty * safeScale

  if (COARSE_UNITS.has(unit.toLowerCase())) {
    const step = scaled < 50 ? 1 : 5
    const rounded = Math.round(scaled / step) * step

    return `${rounded} ${unit}`
  }

  return `${formatQuantity(scaled, '.')} ${unit}`
}

export const getConversionNoteKey = (conversion: IngredientConversion, mode: ConversionMode): string => {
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
