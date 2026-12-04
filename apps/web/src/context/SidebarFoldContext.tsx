import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ReactNode } from 'react'

const SIDEBAR_FOLD_DURATION_MS = 500

interface SidebarFoldContextValue {
  folded: boolean
  setFolded: (folded: boolean) => void
}

const SidebarFoldContext = createContext<SidebarFoldContextValue | null>(null)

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

export const useSidebarFold = () => {
  const context = useContext(SidebarFoldContext)
  if (!context) {
    throw new Error('useSidebarFold must be used within SidebarFoldProvider')
  }

  return context
}
