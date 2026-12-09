import { useLayoutEffect, useMemo } from 'react'
import type { NavigationProp, NavigationState } from '@react-navigation/native'
import type { HouseholdOut } from '@carrot/shared/types'
import { buildEditModeHeaderOptions, buildViewHeaderOptions } from './buildRecipeDetailHeaderOptions'
import { createHeaderStore } from './headerStore'
import { logHeaderSetOptions } from './scrollDiagnostics'

export { TOGGLE_HOUSEHOLD_PREFIX, SHARE_PUBLICLY, TOGGLE_ORIGINAL_UNITS } from './HeaderItems'

type RecipeDetailNavigation = Omit<NavigationProp<ReactNavigation.RootParamList>, 'getState'> & {
  getState(): NavigationState | undefined
}

export const useRecipeDetailHeader = ({
  navigation,
  editing,
  recipeHouseholdIds,
  handleEdit,
  editPending,
  handleCancelEdit,
  handleSaveEdit,
  editDirty,
  editHasInvalidQty,
  editSaving,
  transitioning,
  handleOpenMealPlanSheet,
  households,
  handlePressRecipeAction,
  handleSharePublicly,
  unitSetting,
  showOriginalUnits,
}: {
  navigation: RecipeDetailNavigation
  editing: boolean
  recipeHouseholdIds: string[]
  handleEdit: () => void
  editPending: boolean
  handleCancelEdit: () => void
  handleSaveEdit: () => void
  editDirty: boolean
  editHasInvalidQty: boolean
  editSaving: boolean
  transitioning: boolean
  handleOpenMealPlanSheet: () => void
  households: HouseholdOut[]
  handlePressRecipeAction: ({ nativeEvent }: { nativeEvent: { event: string } }) => void
  handleSharePublicly: () => void
  unitSetting: string
  showOriginalUnits: boolean
}) => {  const store = useMemo(createHeaderStore, [])
  const viewOptions = useMemo(() => buildViewHeaderOptions(store), [store])
  const editOptions = useMemo(() => buildEditModeHeaderOptions(store), [store])

  // Layout effect so the items already show the new state when the options (below) apply.
  useLayoutEffect(() => {
    store.handlers.onEdit = handleEdit
    store.handlers.onCancel = handleCancelEdit
    store.handlers.onSave = handleSaveEdit
    store.handlers.onOpenMealPlanSheet = handleOpenMealPlanSheet
    store.handlers.onPressRecipeAction = handlePressRecipeAction
    store.handlers.onSharePublicly = handleSharePublicly
  }, [
    store,
    handleEdit,
    handleCancelEdit,
    handleSaveEdit,
    handleOpenMealPlanSheet,
    handlePressRecipeAction,
    handleSharePublicly,
  ])

  const saveDisabled = !editDirty || editSaving || editHasInvalidQty
  useLayoutEffect(() => {
    store.set({
      editPending,
      transitioning,
      editDirty,
      saveDisabled,
      households,
      recipeHouseholdIds,
      unitSetting,
      showOriginalUnits,
    })
  }, [store, editPending, transitioning, editDirty, saveDisabled, households, recipeHouseholdIds, unitSetting, showOriginalUnits])

  // The only setOptions call: once per mode. Dynamic state flows through the store, never through new options.
  useLayoutEffect(() => {
    logHeaderSetOptions(editing ? 'edit' : 'view')
    navigation.setOptions(editing ? editOptions : viewOptions)
  }, [navigation, editing, editOptions, viewOptions])
}
