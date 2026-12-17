import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { SaveComponent } from '@carrot/shared/types'
import { resolveUnitMode } from '@carrot/shared/utils/unitConversions'
import { translateUnit } from '@carrot/shared/utils/translateUnit'
import {
  displayIngredientWithLocalizedUnit,
  getScaledIngredientValues,
} from './helpers'
import { formatIngredientParts } from '../../utils/ingredientDisplay'

export interface UnifiedIngredient {
  key: string
  component: SaveComponent
  componentIndex: number
  ingredient: string
  ingredientIndex: number
}

export interface IngredientParts {
  amount: string
  name: string
}

export const useUnifiedIngredients = (
  components: SaveComponent[],
  unitSystem: string,
  showOriginal: boolean,
  servingScale: number
) => {
  const { t } = useTranslation()
  const mode = resolveUnitMode(unitSystem, showOriginal)
  const items = useMemo<UnifiedIngredient[]>(
    () =>
      components.flatMap((component, componentIndex) =>
        getScaledIngredientValues(component, mode, servingScale).map(
          (ingredient, ingredientIndex) => ({
            key: `${componentIndex}-${ingredientIndex}`,
            component,
            componentIndex,
            ingredient,
            ingredientIndex,
          })
        )
      ),
    [components, servingScale, mode]
  )
  const unitLabel = (unit: string, qty: string) => translateUnit(t, unit, qty)
  const format = (ingredient: string) =>
    displayIngredientWithLocalizedUnit(ingredient, unitLabel)
  const formatParts = (ingredient: string): IngredientParts =>
    formatIngredientParts(ingredient, unitLabel)

  return { items, format, formatParts }
}
