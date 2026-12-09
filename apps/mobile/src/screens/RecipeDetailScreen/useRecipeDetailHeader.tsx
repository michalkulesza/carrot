import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuView, type MenuAction } from '@react-native-menu/menu'
import type { NavigationProp, NavigationState } from '@react-navigation/native'
import type { NativeStackHeaderItemCustom } from '@react-navigation/native-stack'
import type { HouseholdOut } from '@carrot/shared/types'
import { buildEditHeaderOptions } from './buildEditHeaderOptions'
import { IconButton } from '../../components/ui'

export const TOGGLE_HOUSEHOLD_PREFIX = 'toggle-household-'
export const SHARE_PUBLICLY = 'share-publicly'
export const TOGGLE_ORIGINAL_UNITS = 'toggle-original-units'

type RecipeDetailNavigation = Omit<NavigationProp<ReactNavigation.RootParamList>, 'getState'> & {
  getState(): NavigationState | undefined
}

const useViewHeaderItems = ({
  recipeHouseholdIds,
  onOpenMealPlanSheet,
  households,
  onPressRecipeAction,
  onSharePublicly,
  onEdit,
  editPending,
  transitioning,
  unitSetting,
  showOriginalUnits,
}: {
  recipeHouseholdIds: string[]
  onOpenMealPlanSheet: () => void
  households: HouseholdOut[]
  onPressRecipeAction: ({ nativeEvent }: { nativeEvent: { event: string } }) => void
  onSharePublicly: () => void
  onEdit: () => void
  editPending: boolean
  transitioning: boolean
  unitSetting: string
  showOriginalUnits: boolean
}) => {
  const { t } = useTranslation()
  const publicShareSelectedRef = useRef(false)
  const recipeActions = useMemo<MenuAction[]>(
    () => {
      const publicAction: MenuAction = { id: SHARE_PUBLICLY, title: t('publicShare.sharePublicly') }
      const unitsTitle = t(showOriginalUnits ? 'conversion.showConverted' : 'conversion.showOriginal')
      const unitsActions: MenuAction[] =
        unitSetting === 'original' ? [] : [{ id: TOGGLE_ORIGINAL_UNITS, title: unitsTitle }]
      if (households.length === 0) return [publicAction, ...unitsActions]
      return [
        publicAction,
        {
          id: 'in-households',
          title: t('recipes.inHouseholds'),
          subactions: households.map((h) => ({
            id: `${TOGGLE_HOUSEHOLD_PREFIX}${h.id}`,
            title: h.name,
            state: recipeHouseholdIds.includes(h.id) ? 'on' : 'off',
          })),
        },
        ...unitsActions,
      ]
    },
    [households, recipeHouseholdIds, showOriginalUnits, unitSetting, t],
  )
  const handleMenuAction = useCallback(({ nativeEvent }: { nativeEvent: { event: string } }) => {
    if (nativeEvent.event === SHARE_PUBLICLY) {
      publicShareSelectedRef.current = true
      return
    }
    onPressRecipeAction({ nativeEvent })
  }, [onPressRecipeAction])

  const handleMenuClose = useCallback(() => {
    if (!publicShareSelectedRef.current) return
    publicShareSelectedRef.current = false
    setTimeout(onSharePublicly, 0)
  }, [onSharePublicly])

  return useCallback((): NativeStackHeaderItemCustom[] => {
    const calendarItem: NativeStackHeaderItemCustom = {
      type: 'custom',
      hidesSharedBackground: true,
      element: (
        <IconButton
          variant="frosted"
          icon="calendar"
          onPress={onOpenMealPlanSheet}
          accessibilityLabel={t('mealPlan.addToMealPlan')}
        />
      ),
    }
    const shareItem: NativeStackHeaderItemCustom = {
      type: 'custom',
      hidesSharedBackground: true,
      element: (
        <MenuView
          title={t('recipes.recipeActions')}
          actions={recipeActions}
          onPressAction={handleMenuAction}
          onCloseMenu={handleMenuClose}
        >
          <IconButton variant="frosted" icon="square.and.arrow.up" accessibilityLabel={t('recipes.recipeActions')} />
        </MenuView>
      ),
    }
    const editItem: NativeStackHeaderItemCustom = {
      type: 'custom',
      hidesSharedBackground: true,
      element: (
        <IconButton
          variant="frosted"
          icon="pencil"
          onPress={onEdit}
          loading={editPending}
          disabled={transitioning}
          accessibilityLabel={t('common.edit')}
        />
      ),
    }

    return recipeActions.length > 0 ? [calendarItem, shareItem, editItem] : [calendarItem, editItem]
  }, [editPending, transitioning, handleMenuAction, handleMenuClose, onEdit, onOpenMealPlanSheet, recipeActions, t])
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
}) => {
  const { t } = useTranslation()
  const cancelRef = useRef(handleCancelEdit)
  const saveRef = useRef(handleSaveEdit)

  useEffect(() => {
    cancelRef.current = handleCancelEdit
    saveRef.current = handleSaveEdit
  }, [handleCancelEdit, handleSaveEdit])

  const handleCancelPress = useCallback(() => cancelRef.current(), [])
  const handleSavePress = useCallback(() => saveRef.current(), [])

  const viewHeaderRightItems = useViewHeaderItems({
    recipeHouseholdIds,
    onOpenMealPlanSheet: handleOpenMealPlanSheet,
    households,
    onPressRecipeAction: handlePressRecipeAction,
    onSharePublicly: handleSharePublicly,
    onEdit: handleEdit,
    editPending,
    transitioning,
    unitSetting,
    showOriginalUnits,
  })

  useLayoutEffect(() => {
    if (editing) {
      const editHeaderOptions = buildEditHeaderOptions({
        t,
        dirty: editDirty,
        saveDisabled: !editDirty || editSaving || editHasInvalidQty,
        transitioning,
        onCancel: handleCancelPress,
        onSave: handleSavePress,
      })

      navigation.setOptions(editHeaderOptions)
    } else {
      navigation.setOptions({
        gestureEnabled: true,
        headerTransparent: true,
        headerTitle: '',
        headerShadowVisible: false,
        headerLeft: undefined,
        unstable_headerLeftItems: undefined,
        headerRight: undefined,
        unstable_headerRightItems: viewHeaderRightItems,
      })
    }
  }, [
    navigation,
    editing,
    editDirty,
    editHasInvalidQty,
    editSaving,
    transitioning,
    handleCancelPress,
    handleSavePress,
    t,
    viewHeaderRightItems,
  ])
}
