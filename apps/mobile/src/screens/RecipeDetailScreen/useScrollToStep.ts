import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { ScrollView, View } from 'react-native'

const SETTLE_DELAY_MS = 350
export const HEADER_HEIGHT = 56
const TOP_BREATHING_ROOM = 12

export interface StepFocusTarget {
  componentIndex: number
  stepIndex: number
  key: string
}

interface UseScrollToStepArgs {
  scrollRef: RefObject<ScrollView | null>
  offsetRef: RefObject<number>
  topInset: number
  focusKey: string | null
  markProgrammaticScroll?: () => void
}

export const useScrollToStep = ({ scrollRef, offsetRef, topInset, focusKey, markProgrammaticScroll }: UseScrollToStepArgs) => {
  const handledKeyRef = useRef<string | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const frameRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current)
    },
    [],
  )

  return useCallback(
    (row: View | null) => {
      if (!row || focusKey === null || handledKeyRef.current === focusKey) return

      handledKeyRef.current = focusKey
      const topClearance = topInset + HEADER_HEIGHT + TOP_BREATHING_ROOM

      frameRef.current = requestAnimationFrame(() => {
        timeoutRef.current = setTimeout(() => {
          row.measureInWindow((_x, y) => {
            const target = Math.max(0, offsetRef.current + y - topClearance)
            markProgrammaticScroll?.()
            scrollRef.current?.scrollTo({ y: target, animated: true })
          })
        }, SETTLE_DELAY_MS)
      })
    },
    [focusKey, topInset, scrollRef, offsetRef, markProgrammaticScroll],
  )
}
