import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { RecipeOut, SaveComponent } from '@carrot/shared/types'
import {
  applyIngredientReplace,
  applyIngredientRestore,
} from '@carrot/shared/utils/ingredientSubstitution'
import { updateRecipe } from '../../api/client'
import { buildRecipeUpdateFromRecipe, toEditState } from './helpers'

type EditState = ReturnType<typeof toEditState>

/** Replace / restore a single ingredient and persist the result immediately. */
export const useIngredientSubstitution = ({
  recipe,
  localNotes,
  onUpdated,
  setDraft,
}: {
  recipe: RecipeOut | null
  localNotes: string
  onUpdated?: (r: RecipeOut) => void
  setDraft: (draft: EditState) => void
}) => {
  const { t } = useTranslation()

  const applySubstitutionUpdate = async (
    newComponents: SaveComponent[] | null,
    failureMessage: string
  ) => {
    if (!recipe || !newComponents) return
    try {
      const updated = await updateRecipe(
        recipe.id,
        buildRecipeUpdateFromRecipe(recipe, {
          components: newComponents,
          notes: localNotes.trim() || null,
        })
      )
      onUpdated?.(updated)
      setDraft(toEditState(updated))
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : failureMessage, {
        timeout: 3000,
      })
    }
  }

  const handleReplaceIngredient = (
    ci: number,
    ii: number,
    substitute: string
  ) =>
    applySubstitutionUpdate(
      recipe
        ? applyIngredientReplace(
            recipe.components as SaveComponent[],
            ci,
            ii,
            substitute
          )
        : null,
      t('recipes.failedToApplySubstitute')
    )

  const handleRestoreIngredient = (ci: number, ii: number) =>
    applySubstitutionUpdate(
      recipe
        ? applyIngredientRestore(recipe.components as SaveComponent[], ci, ii)
        : null,
      t('recipes.failedToRestoreIngredient')
    )

  return { handleReplaceIngredient, handleRestoreIngredient }
}
