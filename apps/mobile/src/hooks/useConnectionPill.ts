import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useIsOffline } from './useIsOffline'
import { useSyncStatus } from './useSyncStatus'

export type ConnectionPillPhase = 'hidden' | 'offline' | 'syncing' | 'synced'

const MIN_SYNCING_MS = 900 // long enough to read, and for refetches to start after reconnect
const MAX_SYNCING_MS = 8000 // never hang on "Syncing" if a query is slow
const SYNCED_HOLD_MS = 1500

// Drives the status pill: offline -> syncing -> synced -> hidden. The pill only appears if the
// device was offline long enough for the "offline" phase to show (useIsOffline debounces 1 s).
export const useConnectionPill = () => {
  const queryClient = useQueryClient()
  const offline = useIsOffline()
  const { pendingCount, isSyncing } = useSyncStatus()
  const [phase, setPhase] = useState<ConnectionPillPhase>('hidden')
  const [minElapsed, setMinElapsed] = useState(false)

  useEffect(() => {
    if (offline) setPhase('offline')
    else setPhase((p) => (p === 'offline' ? 'syncing' : p))
  }, [offline])

  useEffect(() => {
    if (phase !== 'syncing') return
    void queryClient.resumePausedMutations()
    const minTimer = setTimeout(() => setMinElapsed(true), MIN_SYNCING_MS)
    const maxTimer = setTimeout(() => setPhase('synced'), MAX_SYNCING_MS)
    return () => {
      clearTimeout(minTimer)
      clearTimeout(maxTimer)
      setMinElapsed(false)
    }
  }, [phase, queryClient])

  useEffect(() => {
    if (phase === 'syncing' && minElapsed && !isSyncing) setPhase('synced')
  }, [phase, minElapsed, isSyncing])

  useEffect(() => {
    if (phase !== 'synced') return
    const timer = setTimeout(() => setPhase('hidden'), SYNCED_HOLD_MS)
    return () => clearTimeout(timer)
  }, [phase])

  return { phase, pendingCount }
}
