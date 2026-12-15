import { useCallback, useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { AccessibilityInfo, Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { menuIcons, useContextMenu, type ContextMenuAnchor } from '../../components/ContextMenu'
import { mediumHaptic, successHaptic } from '../../components/ui/haptics'
import { CLEAR_MUTATION_DELAY_MS } from './motion'

interface UseClearDoneParams {
  completedCount: number
  hasVisibleCompleted: boolean
  instant: boolean
  dragActiveRef: MutableRefObject<boolean>
  clearCompleted: (variables: undefined, options: { onSuccess: () => void; onError: () => void; onSettled: () => void }) => void
}

export const useClearDone = ({
  completedCount,
  hasVisibleCompleted,
  instant,
  dragActiveRef,
  clearCompleted,
}: UseClearDoneParams) => {
  const { t } = useTranslation()
  const { openMenu } = useContextMenu()
  const [clearing, setClearing] = useState(false)
  const clearPendingRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current)
  }, [])

  const runClear = useCallback((count: number) => {
    const handleSuccess = () => {
      successHaptic()
      AccessibilityInfo.announceForAccessibility(t('shoppingList.clearedAnnouncement', { count }))
    }
    const handleError = () => Alert.alert(t('common.somethingWentWrong'))
    const handleSettled = () => {
      clearPendingRef.current = false
      setClearing(false)
    }

    clearCompleted(undefined, { onSuccess: handleSuccess, onError: handleError, onSettled: handleSettled })
  }, [clearCompleted, t])

  const handleConfirm = useCallback(() => {
    if (clearPendingRef.current) return

    clearPendingRef.current = true
    mediumHaptic()

    if (instant || !hasVisibleCompleted) {
      runClear(completedCount)
      return
    }

    setClearing(true)
    timerRef.current = setTimeout(() => runClear(completedCount), CLEAR_MUTATION_DELAY_MS)
  }, [completedCount, hasVisibleCompleted, instant, runClear])

  const handleClear = useCallback((anchor?: ContextMenuAnchor) => {
    if (dragActiveRef.current || clearPendingRef.current) return

    openMenu({
      anchor,
      title: t('shoppingList.clearDoneConfirm', { count: completedCount }),
      message: t('shoppingList.clearDoneMessage'),
      items: [
        {
          key: 'clear-done',
          label: t('shoppingList.clearCompleted'),
          icon: menuIcons.trash,
          destructive: true,
          onPress: handleConfirm,
        },
      ],
    })
  }, [completedCount, dragActiveRef, handleConfirm, openMenu, t])

  return { clearing, handleClear }
}
