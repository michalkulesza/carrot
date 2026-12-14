import { useCallback, useMemo } from 'react'
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native'
import { useTranslation } from 'react-i18next'
import type { DishType } from '@carrot/shared/taxonomy'
import { menuIcons, useContextMenu, type ContextMenuAnchor } from '../ContextMenu'
import { useMeasuredAnchor } from '../../hooks/useMeasuredAnchor'
import { mediumHaptic } from '../ui/haptics'

const CHANGE_THUMBNAIL_ACTION = 'changeThumbnail'

interface UseDishTypeThumbnailMenuParams {
  dishType: DishType
  onChangeThumbnail: (dishType: DishType) => void
}

export const useDishTypeThumbnailMenu = ({ dishType, onChangeThumbnail }: UseDishTypeThumbnailMenuParams) => {
  const { t } = useTranslation()
  const { openMenu } = useContextMenu()

  const changeLabel = t('browse.changeThumbnail')
  const accessibilityActions = useMemo<AccessibilityActionInfo[]>(
    () => [{ name: CHANGE_THUMBNAIL_ACTION, label: changeLabel }],
    [changeLabel],
  )

  const handleChangeThumbnail = useCallback(() => onChangeThumbnail(dishType), [dishType, onChangeThumbnail])

  const handleOpenMenu = useCallback(
    (anchor: ContextMenuAnchor) => {
      mediumHaptic()
      openMenu({
        anchor,
        items: [{ key: CHANGE_THUMBNAIL_ACTION, label: changeLabel, icon: menuIcons.photo, onPress: handleChangeThumbnail }],
      })
    },
    [openMenu, changeLabel, handleChangeThumbnail],
  )
  const { ref: anchorRef, measure: handleLongPress } = useMeasuredAnchor(handleOpenMenu)

  const handleAccessibilityAction = useCallback(
    ({ nativeEvent }: AccessibilityActionEvent) => {
      if (nativeEvent.actionName === CHANGE_THUMBNAIL_ACTION) handleChangeThumbnail()
    },
    [handleChangeThumbnail],
  )

  return { anchorRef, accessibilityActions, handleLongPress, handleAccessibilityAction }
}
