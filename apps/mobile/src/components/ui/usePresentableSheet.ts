import { useCallback, useMemo, useRef, type RefObject } from 'react'
import type { BottomSheetModal } from '@gorhom/bottom-sheet'

const REPRESENT_GUARD_MS = 300

export interface PresentableSheet {
  ref: RefObject<BottomSheetModal | null>
  present: () => void
  sheetProps: {
    onAnimate: (fromIndex: number, toIndex: number) => void
    onDismiss: () => void
  }
}

export const usePresentableSheet = (onClosed?: () => void): PresentableSheet => {
  const ref = useRef<BottomSheetModal>(null)
  const openRef = useRef(false)
  const presentedAtRef = useRef(0)

  const present = useCallback(() => {
    const now = Date.now()
    if (openRef.current || now - presentedAtRef.current < REPRESENT_GUARD_MS) return

    openRef.current = true
    presentedAtRef.current = now
    ref.current?.present()
  }, [])

  const markClosed = useCallback(() => {
    if (!openRef.current) return

    openRef.current = false
    onClosed?.()
  }, [onClosed])

  const handleAnimate = useCallback(
    (_fromIndex: number, toIndex: number) => {
      if (toIndex === -1) markClosed()
    },
    [markClosed],
  )

  const sheetProps = useMemo(() => ({ onAnimate: handleAnimate, onDismiss: markClosed }), [handleAnimate, markClosed])

  return useMemo(() => ({ ref, present, sheetProps }), [present, sheetProps])
}
