import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { SidebarFoldContext } from './useSidebarFold'

const SIDEBAR_FOLD_DURATION_MS = 500

export const SidebarFoldProvider = ({ children }: { children: ReactNode }) => {
  const [folded, setFoldedState] = useState(false)
  const animatingRef = useRef(false)
  const requestedRef = useRef(false)
  const timeoutRef = useRef<number | undefined>(undefined)

  const setFolded = useCallback((next: boolean) => {
    requestedRef.current = next
    if (animatingRef.current) return

    animatingRef.current = true
    setFoldedState(next)
    timeoutRef.current = window.setTimeout(() => {
      animatingRef.current = false
      setFoldedState(requestedRef.current)
    }, SIDEBAR_FOLD_DURATION_MS)
  }, [])

  useEffect(() => () => window.clearTimeout(timeoutRef.current), [])

  const value = useMemo(() => ({ folded, setFolded }), [folded, setFolded])

  return (
    <SidebarFoldContext.Provider value={value}>
      {children}
    </SidebarFoldContext.Provider>
  )
}
