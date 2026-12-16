import { useEffect, useMemo, useRef } from 'react'
import type { SwipeRowCoordinator, SwipeRowMethods } from './SwipeRowCoordinator'

interface AutoCloseTimer {
  id: string
  handle: ReturnType<typeof setTimeout>
}

// Screen-level registry: lets at most one row keep its action revealed across a screen's rows.
// With autoCloseMs, the open row also closes itself after that long; without it there is no timer.
export const useCreateSwipeRowCoordinator = (autoCloseMs?: number): SwipeRowCoordinator => {
  const rowsRef = useRef(new Map<string, SwipeRowMethods>())
  const timerRef = useRef<AutoCloseTimer | null>(null)

  const coordinator = useMemo<SwipeRowCoordinator>(() => {
    const cancelTimer = () => {
      if (!timerRef.current) return

      clearTimeout(timerRef.current.handle)
      timerRef.current = null
    }

    const closeOthers = (id: string) => {
      rowsRef.current.forEach((methods, rowId) => {
        if (rowId !== id) methods.close()
      })
    }

    return {
      register: (id, methods) => {
        rowsRef.current.set(id, methods)
        return () => {
          if (rowsRef.current.get(id) === methods) rowsRef.current.delete(id)
        }
      },
      notifyOpening: (id) => {
        cancelTimer()
        closeOthers(id)
      },
      notifyOpened: (id) => {
        closeOthers(id)
        cancelTimer()
        if (autoCloseMs === undefined) return

        const handle = setTimeout(() => {
          timerRef.current = null
          rowsRef.current.get(id)?.close()
        }, autoCloseMs)
        timerRef.current = { id, handle }
      },
      notifyClosing: (id) => {
        if (timerRef.current?.id === id) cancelTimer()
      },
      closeAll: () => {
        cancelTimer()
        rowsRef.current.forEach((methods) => methods.close())
      },
    }
  }, [autoCloseMs])

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current.handle)
    timerRef.current = null
  }, [])

  return coordinator
}
