import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { matchedAllergens, matchesActiveAllergen } from '@carrot/shared/utils/allergenKeys'
import type { IngredientEntry } from './helpers'
import { getAllergenName, getAllergenNames, getIngredientName } from './swapHelpers'

export const useIngredientAllergenLabels = (
  entry: IngredientEntry,
  name: string,
  needed: boolean,
  activeAllergens: string[],
) => {
  const { t } = useTranslation()
  const { allergenFlag } = entry

  return useMemo(() => {
    if (!needed) return null

    const allergenName = getAllergenNames(t, matchedAllergens(allergenFlag, activeAllergens))
    return {
      originalName: getIngredientName(allergenFlag?.original_display ?? ''),
      swapChipLabel: t('recipes.swapChipLabel', { allergen: allergenName }),
      swapChipAccessibility: t('recipes.swapChipAccessibility', { allergen: allergenName, old: name }),
    }
  }, [needed, allergenFlag, activeAllergens, name, t])
}

export type IngredientAllergenLabels = NonNullable<ReturnType<typeof useIngredientAllergenLabels>>

export const useLinkedAllergenText = (entry: IngredientEntry, activeAllergens: string[]) => {
  const { t } = useTranslation()
  const { linkedAllergens } = entry

  return useMemo(() => {
    if (!linkedAllergens?.length) return null

    const labels = linkedAllergens
      .filter((allergen) => matchesActiveAllergen(allergen, activeAllergens))
      .map((allergen) => getAllergenName(t, allergen))
    if (labels.length === 0) return null

    return `${t('recipes.fromLinkedRecipe')}: ${labels.join(', ')}`
  }, [linkedAllergens, activeAllergens, t])
}
