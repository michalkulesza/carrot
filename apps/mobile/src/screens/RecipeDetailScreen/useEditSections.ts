import { MAX_SERVINGS, MIN_SERVINGS } from '@carrot/shared/utils/servings'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import type { RecipeTaxonomy } from '@carrot/shared/taxonomy'
import type { RecipeOut, ShoppingCategory, StatedEquivalent, UnitSystem } from '@carrot/shared/types'
import { hasIngredientConversions } from '@carrot/shared/utils/unitConversions'
import type { StructuredIngredient } from '@carrot/shared/utils/ingredientUtils'
import { getCheckingLines, isIngredientEmpty, type EditDraft } from './helpers'
import type { useEditDraft } from './useEditDraft'
import { useItemSheetTarget } from './useItemSheetTarget'
import { buildStoredVariants } from './useUnitPreview'

type EditDraftState = ReturnType<typeof useEditDraft>

type EditSectionsArgs = {
  draft: EditDraft | null
  // False while the draft is not being edited (recipe page in read mode): open sheets are reset.
  active: boolean
  checkingRecipe: RecipeOut | null
  // The recipe being edited (null on the new-recipe screen, which has no stored lines or conversions).
  storedRecipe: RecipeOut | null
  // The reader's unit system for this recipe: 'original' hides the unit preview and caption.
  unitMode: UnitSystem
} & Pick<
  EditDraftState,
  | 'handleServingsChange'
  | 'updateComp'
  | 'setIngredient'
  | 'setStatedEquivalent'
  | 'setIngredientCategory'
  | 'addIngredient'
  | 'removeIngredient'
  | 'setStep'
  | 'addStep'
  | 'removeStep'
  | 'setDraft'
>

// Sheet targeting and draft callbacks shared by the edit form on the recipe page and the new-recipe screen.
export const useEditSections = ({
  draft,
  active,
  checkingRecipe,
  storedRecipe,
  unitMode,
  handleServingsChange,
  updateComp,
  setIngredient,
  setStatedEquivalent,
  setIngredientCategory,
  addIngredient,
  removeIngredient,
  setStep,
  addStep,
  removeStep,
  setDraft,
}: EditSectionsArgs) => {
  const draftRef = useRef(draft)
  const { isOff: isAiOff } = useAiConsent()
  // With AI off nothing is being checked, so no line may show a checking spinner.
  const checkingLines = useMemo(
    () => (checkingRecipe && !isAiOff ? getCheckingLines(checkingRecipe) : null),
    [checkingRecipe, isAiOff],
  )
  const checkingRecipeId = checkingRecipe?.id
  const hasCheckingLine = checkingLines?.some((lines) => lines.some(Boolean)) ?? false

  useEffect(() => {
    if (hasCheckingLine && checkingRecipeId) trackAllergenCheckingSeen(checkingRecipeId, 'line')
  }, [hasCheckingLine, checkingRecipeId])

  useLayoutEffect(() => {
    draftRef.current = draft
  }, [draft])

  const getIngredientCount = useCallback((ci: number) => draftRef.current?.components[ci]?.ingredients.length ?? 0, [])
  const isIngredientBlank = useCallback((ci: number, ii: number) => {
    const ingredient = draftRef.current?.components[ci]?.ingredients[ii]

    return !!ingredient && isIngredientEmpty(ingredient)
  }, [])

  const getStepCount = useCallback((ci: number) => draftRef.current?.components[ci]?.steps.length ?? 0, [])
  const isStepBlank = useCallback((ci: number, si: number) => {
    const step = draftRef.current?.components[ci]?.steps[si]

    return step !== undefined && step.trim() === ''
  }, [])

  const ingredientSheet = useItemSheetTarget({
    getCount: getIngredientCount,
    isEmpty: isIngredientBlank,
    add: addIngredient,
    remove: removeIngredient,
  })
  const stepSheet = useItemSheetTarget({
    getCount: getStepCount,
    isEmpty: isStepBlank,
    add: addStep,
    remove: removeStep,
  })

  const resetIngredientSheet = ingredientSheet.reset
  const resetStepSheet = stepSheet.reset
  useEffect(() => {
    if (active) return
    resetIngredientSheet()
    resetStepSheet()
  }, [active, resetIngredientSheet, resetStepSheet])

  const ingredientTarget = ingredientSheet.target
  const ingredientComponent = ingredientTarget ? draft?.components[ingredientTarget.ci] : undefined
  const sheetIngredient = ingredientTarget ? ingredientComponent?.ingredients[ingredientTarget.ii] ?? null : null
  const sheetOriginalQty = ingredientTarget ? ingredientComponent?.original_qtys[ingredientTarget.ii] ?? '' : ''
  const sheetStatedEquivalent = ingredientTarget
    ? ingredientComponent?.stated_equivalents[ingredientTarget.ii] ?? null
    : null
  const sheetCategory = ingredientTarget
    ? ingredientComponent?.shopping_list_categories[ingredientTarget.ii] ?? 'other'
    : 'other'
  const storedComponents = storedRecipe?.components
  const storedVariants = useMemo(
    () => (storedComponents ? buildStoredVariants(storedComponents, unitMode) : null),
    [storedComponents, unitMode],
  )
  const showOriginalUnitsCaption =
    unitMode !== 'original' && !!storedComponents && hasIngredientConversions(storedComponents, unitMode)
  const canRemoveIngredient = (ingredientComponent?.ingredients.length ?? 0) > 1

  const stepTarget = stepSheet.target
  const stepComponent = stepTarget ? draft?.components[stepTarget.ci] : undefined
  const sheetStep = stepTarget ? stepComponent?.steps[stepTarget.ii] ?? null : null
  const canRemoveStep = (stepComponent?.steps.length ?? 0) > 1

  const servings = Number(draft?.servings) || 0
  const totalTimeMinutes = draft?.totalTimeMinutes ?? ''
  const kcal = draft?.kcal ?? ''
  const protein = draft?.protein ?? ''
  const fat = draft?.fat ?? ''
  const carbs = draft?.carbs ?? ''
  const nutritionValues = useMemo(
    () => ({ totalTimeMinutes, kcal, protein, fat, carbs }),
    [totalTimeMinutes, kcal, protein, fat, carbs],
  )

  const handleTaxonomyChange = useCallback(
    (taxonomy: RecipeTaxonomy) => setDraft((prev) => prev && { ...prev, taxonomy }),
    [setDraft],
  )

  const handleTitleChange = useCallback(
    (title: string) => setDraft((prev) => prev && { ...prev, title }),
    [setDraft],
  )

  const handleGroupNameChange = useCallback(
    (ci: number, name: string) => updateComp(ci, { name }),
    [updateComp],
  )

  const handleDecreaseServings = useCallback(
    () => handleServingsChange(Math.max(MIN_SERVINGS, servings - 1)),
    [handleServingsChange, servings],
  )
  const handleIncreaseServings = useCallback(
    () => handleServingsChange(Math.min(MAX_SERVINGS, servings + 1)),
    [handleServingsChange, servings],
  )

  const handleSheetIngredientChange = useCallback(
    (ingredient: StructuredIngredient, statedEquivalent: StatedEquivalent | null) => {
      if (!ingredientTarget) return
      setIngredient(ingredientTarget.ci, ingredientTarget.ii, ingredient)
      // The sheet works out the equivalent from the ingredient it opened with; that result wins over the
      // keystroke-by-keystroke rule setIngredient applies.
      setStatedEquivalent(ingredientTarget.ci, ingredientTarget.ii, statedEquivalent)
    },
    [ingredientTarget, setIngredient, setStatedEquivalent],
  )

  const handleSheetClearStatedEquivalent = useCallback(() => {
    if (ingredientTarget) setStatedEquivalent(ingredientTarget.ci, ingredientTarget.ii, null)
  }, [ingredientTarget, setStatedEquivalent])

  const { handleDismiss: dismissIngredientSheet, getTarget: getIngredientTarget } = ingredientSheet
  // Closing the sheet with an invalid amount puts back the ingredient as it was when the sheet opened, in the same
  // update that clears the target. Remove clears the target first, so a removed ingredient is not reverted.
  const handleIngredientSheetDismiss = useCallback(
    (revert?: { ingredient: StructuredIngredient; statedEquivalent: StatedEquivalent | null }) => {
      const dismissed = getIngredientTarget()
      if (dismissed && revert) {
        setIngredient(dismissed.ci, dismissed.ii, revert.ingredient)
        setStatedEquivalent(dismissed.ci, dismissed.ii, revert.statedEquivalent)
        // Keep the ref current so the new-row blank check sees the reverted ingredient.
        const current = draftRef.current
        if (current) {
          draftRef.current = {
            ...current,
            components: current.components.map((component, ci) =>
              ci === dismissed.ci
                ? { ...component, ingredients: component.ingredients.map((ing, ii) => (ii === dismissed.ii ? revert.ingredient : ing)) }
                : component,
            ),
          }
        }
      }
      dismissIngredientSheet()
    },
    [getIngredientTarget, dismissIngredientSheet, setIngredient, setStatedEquivalent],
  )

  const handleSheetCategoryChange = useCallback(
    (category: ShoppingCategory) => {
      if (ingredientTarget) setIngredientCategory(ingredientTarget.ci, ingredientTarget.ii, category)
    },
    [ingredientTarget, setIngredientCategory],
  )

  const handleSheetStepChange = useCallback(
    (value: string) => {
      if (stepTarget) setStep(stepTarget.ci, stepTarget.ii, value)
    },
    [stepTarget, setStep],
  )

  return {
    checkingLines,
    showOriginalUnitsCaption,
    ingredientSheet,
    stepSheet,
    servings,
    nutritionValues,
    handleTaxonomyChange,
    handleTitleChange,
    handleGroupNameChange,
    handleDecreaseServings,
    handleIncreaseServings,
    ingredientSheetProps: {
      visible: ingredientTarget !== null,
      ingredient: sheetIngredient,
      category: sheetCategory,
      originalQty: sheetOriginalQty,
      canRemove: canRemoveIngredient,
      unitMode,
      targetKey: ingredientTarget ? `${ingredientTarget.ci}:${ingredientTarget.ii}` : null,
      sourceUrl: storedRecipe?.source_url ?? null,
      storedVariants: ingredientTarget ? storedVariants?.[ingredientTarget.ci] ?? null : null,
      statedEquivalent: sheetStatedEquivalent,
      onChange: handleSheetIngredientChange,
      onClearStatedEquivalent: handleSheetClearStatedEquivalent,
      onCategoryChange: handleSheetCategoryChange,
      onRemove: ingredientSheet.handleRemove,
      onDismiss: handleIngredientSheetDismiss,
    },
    stepSheetProps: {
      visible: stepTarget !== null,
      step: sheetStep,
      canRemove: canRemoveStep,
      onChange: handleSheetStepChange,
      onRemove: stepSheet.handleRemove,
      onDismiss: stepSheet.handleDismiss,
    },
  }
}
