import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { selectionHaptic } from '../ui/haptics'
import { useReportOverlay } from '../../lib/openOverlays'
import ContextMenuHost from './ContextMenuHost'
import type { ContextMenuRequest } from './types'

interface ContextMenuContextValue {
  openMenu: (request: ContextMenuRequest) => void
  closeMenu: () => void
}

type Status = 'idle' | 'open' | 'closing'

const ContextMenuContext = createContext<ContextMenuContextValue | null>(null)

export const ContextMenuProvider = ({ children }: { children: ReactNode }) => {
  const [request, setRequest] = useState<ContextMenuRequest | null>(null)
  const [open, setOpen] = useState(false)
  const [visible, setVisible] = useState(false)
  const reportOverlay = useReportOverlay()
  const statusRef = useRef<Status>('idle')
  const requestRef = useRef<ContextMenuRequest | null>(null)
  const pendingRef = useRef<(() => void) | undefined>(undefined)

  const openMenu = useCallback((next: ContextMenuRequest) => {
    if (statusRef.current !== 'idle') return

    statusRef.current = 'open'
    requestRef.current = next
    pendingRef.current = undefined
    setRequest(next)
    setOpen(true)
    setVisible(true)
    reportOverlay(true)
  }, [reportOverlay])

  const beginClose = useCallback((action?: () => void) => {
    if (statusRef.current !== 'open') return

    statusRef.current = 'closing'
    pendingRef.current = action
    setOpen(false)
  }, [])

  const closeMenu = useCallback(() => beginClose(), [beginClose])

  const selectAction = useCallback(
    (action?: () => void) => {
      if (statusRef.current !== 'open') return

      selectionHaptic()
      beginClose(action)
    },
    [beginClose],
  )

  const finalize = useCallback(() => {
    if (statusRef.current !== 'closing') return

    const closed = requestRef.current
    const action = pendingRef.current
    requestRef.current = null
    pendingRef.current = undefined
    statusRef.current = 'idle'
    reportOverlay(false)
    closed?.onClose?.()
    action?.()
  }, [reportOverlay])

  const dismiss = useCallback(() => {
    setRequest(null)
    finalize()
  }, [finalize])

  const handleExited = useCallback(() => {
    setVisible(false)
    // Modal onDismiss is iOS-only.
    if (Platform.OS !== 'ios') dismiss()
  }, [dismiss])

  const value = useMemo(() => ({ openMenu, closeMenu }), [openMenu, closeMenu])

  return (
    <ContextMenuContext.Provider value={value}>
      {children}
      <ContextMenuHost
        request={request}
        open={open}
        visible={visible}
        onSelect={selectAction}
        onRequestClose={closeMenu}
        onExited={handleExited}
        onDismiss={dismiss}
      />
    </ContextMenuContext.Provider>
  )
}

export const useContextMenu = () => {
  const context = useContext(ContextMenuContext)
  if (!context) throw new Error('useContextMenu must be used within ContextMenuProvider')

  return context
}
