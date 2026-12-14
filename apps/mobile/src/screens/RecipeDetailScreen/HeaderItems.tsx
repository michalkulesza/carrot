import { memo, useCallback, useRef } from 'react'
import { View, type GestureResponderEvent } from 'react-native'
import { useTranslation } from 'react-i18next'
import { menuIcons, useContextMenu, type ContextMenuItem } from '../../components/ContextMenu'
import { IconButton } from '../../components/ui'
import { measureAnchorFromPress } from '../../hooks/useMeasuredAnchor'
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
  const { openMenu } = useContextMenu()
  const { households, recipeHouseholdIds, unitSetting, showOriginalUnits } = useHeaderState(store)
  const anchorRef = useRef<View>(null)

  const buildItems = useCallback((): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [
      {
        key: SHARE_PUBLICLY,
        label: t('publicShare.sharePublicly'),
        icon: menuIcons.share,
        onPress: () => store.handlers.onSharePublicly(),
      },
    ]
    if (households.length > 0) {
      items.push({
        key: 'in-households',
        label: t('recipes.inHouseholds'),
        icon: menuIcons.group,
        submenu: {
          title: t('recipes.inHouseholds'),
          items: households.map((h) => ({
            key: `${TOGGLE_HOUSEHOLD_PREFIX}${h.id}`,
            label: h.name,
            dotColor: h.color,
            checked: recipeHouseholdIds.includes(h.id),
            onPress: () =>
              store.handlers.onPressRecipeAction({ nativeEvent: { event: `${TOGGLE_HOUSEHOLD_PREFIX}${h.id}` } }),
          })),
        },
      })
    }
    if (unitSetting !== 'original') {
      items.push({
        key: TOGGLE_ORIGINAL_UNITS,
        label: t(showOriginalUnits ? 'conversion.showConverted' : 'conversion.showOriginal'),
        icon: menuIcons.units,
        onPress: () => store.handlers.onPressRecipeAction({ nativeEvent: { event: TOGGLE_ORIGINAL_UNITS } }),
      })
    }

    return items
  }, [households, recipeHouseholdIds, showOriginalUnits, unitSetting, store, t])

  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      measureAnchorFromPress(anchorRef.current, event, (anchor) => {
        openMenu({ anchor, title: t('recipes.recipeActions'), items: buildItems() })
      })
    },
    [buildItems, openMenu, t],
  )

  return (
    <View ref={anchorRef} collapsable={false}>
      <IconButton
        variant="frosted"
        icon="square.and.arrow.up"
        onPressEvent={handlePress}
        accessibilityLabel={t('recipes.recipeActions')}
      />
    </View>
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
