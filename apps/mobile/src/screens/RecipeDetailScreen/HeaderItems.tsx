import { memo, useCallback, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuView, type MenuAction } from '@react-native-menu/menu'
import { IconButton } from '../../components/ui'
import { EditHeaderTitle } from './EditHeader'
import HeaderTextButton from './HeaderTextButton'
import { useHeaderState, type HeaderStore } from './headerStore'

export const TOGGLE_HOUSEHOLD_PREFIX = 'toggle-household-'
export const SHARE_PUBLICLY = 'share-publicly'
export const TOGGLE_ORIGINAL_UNITS = 'toggle-original-units'

interface StoreProps {
  store: HeaderStore
}

// Every component here is mounted once per header mode and reads its dynamic state from the store, so state changes
// never produce new navigation options.

export const CalendarHeaderItem = memo(({ store }: StoreProps) => {
  const { t } = useTranslation()

  return (
    <IconButton
      variant="frosted"
      icon="calendar"
      onPress={() => store.handlers.onOpenMealPlanSheet()}
      accessibilityLabel={t('mealPlan.addToMealPlan')}
    />
  )
})

export const ShareHeaderItem = memo(({ store }: StoreProps) => {
  const { t } = useTranslation()
  const { households, recipeHouseholdIds, unitSetting, showOriginalUnits } = useHeaderState(store)
  const publicShareSelectedRef = useRef(false)

  const actions = useMemo<MenuAction[]>(() => {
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
  }, [households, recipeHouseholdIds, showOriginalUnits, unitSetting, t])

  const handleAction = useCallback(
    ({ nativeEvent }: { nativeEvent: { event: string } }) => {
      if (nativeEvent.event === SHARE_PUBLICLY) {
        publicShareSelectedRef.current = true

        return
      }
      store.handlers.onPressRecipeAction({ nativeEvent })
    },
    [store],
  )

  const handleClose = useCallback(() => {
    if (!publicShareSelectedRef.current) return
    publicShareSelectedRef.current = false
    setTimeout(() => store.handlers.onSharePublicly(), 0)
  }, [store])

  return (
    <MenuView title={t('recipes.recipeActions')} actions={actions} onPressAction={handleAction} onCloseMenu={handleClose}>
      <IconButton variant="frosted" icon="square.and.arrow.up" accessibilityLabel={t('recipes.recipeActions')} />
    </MenuView>
  )
})

export const EditHeaderItem = memo(({ store }: StoreProps) => {
  const { t } = useTranslation()
  const { editPending, transitioning } = useHeaderState(store)

  return (
    <IconButton
      variant="frosted"
      icon="pencil"
      onPress={() => store.handlers.onEdit()}
      loading={editPending}
      disabled={transitioning}
      accessibilityLabel={t('common.edit')}
    />
  )
})

export const CancelHeaderItem = memo(({ store }: StoreProps) => {
  const { t } = useTranslation()
  const { transitioning } = useHeaderState(store)

  return (
    <IconButton
      variant="frosted"
      label={t('common.cancel')}
      accessibilityLabel={t('common.cancel')}
      disabled={transitioning}
      onPress={() => store.handlers.onCancel()}
    />
  )
})

export const SaveHeaderItem = memo(({ store }: StoreProps) => {
  const { t } = useTranslation()
  const { saveDisabled, transitioning } = useHeaderState(store)

  return (
    <IconButton
      variant="primary"
      label={t('common.save')}
      disabled={saveDisabled || transitioning}
      accessibilityLabel={t('common.save')}
      onPress={() => store.handlers.onSave()}
    />
  )
})

export const ConnectedEditHeaderTitle = memo(({ store }: StoreProps) => {
  const { editDirty } = useHeaderState(store)

  return <EditHeaderTitle dirty={editDirty} />
})

export const CancelTextButton = memo(({ store }: StoreProps) => {
  const { t } = useTranslation()
  const { transitioning } = useHeaderState(store)

  return <HeaderTextButton label={t('common.cancel')} onPress={() => store.handlers.onCancel()} disabled={transitioning} />
})

export const SaveTextButton = memo(({ store }: StoreProps) => {
  const { t } = useTranslation()
  const { saveDisabled, transitioning } = useHeaderState(store)

  return (
    <HeaderTextButton
      label={t('common.save')}
      onPress={() => store.handlers.onSave()}
      disabled={saveDisabled || transitioning}
      accent
    />
  )
})
