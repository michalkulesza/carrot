import { useIsFetching, useIsMutating } from '@tanstack/react-query'

// Single source for "is the app still pushing/pulling changes" used by the connection pill.
// TODO(offline mode, docs/specs/mobile-offline-mode.md): the offline mutation queue will feed
// `pendingCount` (queued ops not yet acknowledged by the server) and its drain state will feed
// `isSyncing`. Until the queue exists, "syncing" just means React Query is fetching/mutating after
// a reconnect, and the count is unknown (0).
export const useSyncStatus = () => {
  const pendingCount = 0
  const fetching = useIsFetching()
  const mutating = useIsMutating()
  return { pendingCount, isSyncing: pendingCount > 0 || fetching > 0 || mutating > 0 }
}
