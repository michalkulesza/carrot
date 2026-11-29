import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { BottomSheetModal } from '@gorhom/bottom-sheet'

type SheetStatus = 'closed' | 'opening' | 'open' | 'closing'

const REVEAL_FALLBACK_MS = 400
const MAX_OPEN_ATTEMPTS = 60
const OPEN_INDEX = 0
const CLOSED_INDEX = -1

// The sheet is presented hidden (index -1) so the day list mounts and centres off-screen; mounting it during the
// slide-up made the animation drop frames. It opens once the list reports ready, or after a fallback delay.
// gorhom ignores snapToIndex until it has measured its layout, so the open is retried each frame until it starts.
export const useRevealWhenReady = (sheetRef: RefObject<BottomSheetModal | null>) => {
  const statusRef = useRef<SheetStatus>('closed')
  const revealRequestedRef = useRef(false)
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const frameRef = useRef<number | null>(null)
  const [isActive, setIsActive] = useState(false)

  const cancelPending = useCallback(() => {
    if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current)
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    fallbackTimerRef.current = null
    frameRef.current = null
  }, [])

  const requestOpen = useCallback(
    (attempt: number) => {
      frameRef.current = requestAnimationFrame(() => {
        if (statusRef.current !== 'opening') return

        sheetRef.current?.snapToIndex(OPEN_INDEX)
        if (attempt < MAX_OPEN_ATTEMPTS) requestOpen(attempt + 1)
      })
    },
    [sheetRef],
  )

  const reveal = useCallback(() => {
    if (statusRef.current !== 'opening' || revealRequestedRef.current) return

    revealRequestedRef.current = true
    cancelPending()
    requestOpen(1)
  }, [cancelPending, requestOpen])

  const present = useCallback(() => {
    if (statusRef.current === 'closing') {
      sheetRef.current?.snapToIndex(OPEN_INDEX)
      return
    }
    if (statusRef.current !== 'closed') return

    statusRef.current = 'opening'
    revealRequestedRef.current = false
    setIsActive(true)
    sheetRef.current?.present()
    fallbackTimerRef.current = setTimeout(reveal, REVEAL_FALLBACK_MS)
  }, [reveal, sheetRef])

  const handleAnimate = useCallback(
    (_fromIndex: number, toIndex: number) => {
      if (toIndex === OPEN_INDEX) {
        statusRef.current = 'open'
        cancelPending()
        return
      }

      if (toIndex === CLOSED_INDEX && statusRef.current === 'open') statusRef.current = 'closing'
    },
    [cancelPending],
  )

  const handleDismiss = useCallback(() => {
    cancelPending()
    statusRef.current = 'closed'
    setIsActive(false)
  }, [cancelPending])

  useEffect(() => cancelPending, [cancelPending])

  return { isActive, present, handleReady: reveal, handleAnimate, handleDismiss }
}
