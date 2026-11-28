import { useCallback, useMemo } from 'react'
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native'
import type { MenuAction, NativeActionEvent } from '@react-native-menu/menu'
import { useTranslation } from 'react-i18next'
import type { DishType } from '@carrot/shared/taxonomy'
import { mediumHaptic } from '../ui/haptics'

const CHANGE_THUMBNAIL_ACTION = 'changeThumbnail'

interface UseDishTypeThumbnailMenuParams {
  dishType: DishType
  onChangeThumbnail: (dishType: DishType) => void
}

export const useDishTypeThumbnailMenu = ({ dishType, onChangeThumbnail }: UseDishTypeThumbnailMenuParams) => {
  const { t } = useTranslation()

  const changeLabel = t('browse.changeThumbnail')
  const actions = useMemo<MenuAction[]>(
    () => [{ id: CHANGE_THUMBNAIL_ACTION, title: changeLabel, image: 'photo' }],
    [changeLabel],
  )
  const accessibilityActions = useMemo<AccessibilityActionInfo[]>(
    () => [{ name: CHANGE_THUMBNAIL_ACTION, label: changeLabel }],
    [changeLabel],
  )

  const runAction = useCallback(
    (id: string) => {
      if (id === CHANGE_THUMBNAIL_ACTION) onChangeThumbnail(dishType)
    },
    [dishType, onChangeThumbnail],
  )

  const handlePressAction = useCallback(({ nativeEvent }: NativeActionEvent) => runAction(nativeEvent.event), [runAction])
  const handleAccessibilityAction = useCallback(
    ({ nativeEvent }: AccessibilityActionEvent) => runAction(nativeEvent.actionName),
    [runAction],
  )

  return { actions, accessibilityActions, handlePressAction, handleAccessibilityAction, handleOpenMenu: mediumHaptic }
}
