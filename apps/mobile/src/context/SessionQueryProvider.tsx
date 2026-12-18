import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { IsRestoringProvider, QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import {
  persistQueryClientRestore,
  persistQueryClientSubscribe,
  type Persister,
} from '@tanstack/react-query-persist-client'
import { useQuerySession } from '@carrot/shared/hooks/useQuerySession'

interface SessionQueryProviderProps {
  userId: string | null
  createClient: () => QueryClient
  persister: Persister
  maxAge: number
  /** Changes when older persisted caches can't be read any more. */
  buster: string
  onSessionEnd?: () => void
  children: ReactNode
}

// Gives each account its own query client and its own persisted cache. The app can be killed before the throttled
// write of an emptied cache reaches the disk, so the stored copy names its owner and is dropped for anyone else.
const SessionQueryProvider = ({
  userId,
  createClient,
  persister,
  maxAge,
  buster,
  onSessionEnd,
  children,
}: SessionQueryProviderProps) => {
  const { id, ownerId, client } = useQuerySession(userId, createClient)
  const [restoredClient, setRestoredClient] = useState<QueryClient | null>(null)

  useEffect(() => {
    if (ownerId === null) return

    const options = { queryClient: client, persister, maxAge, buster: `${buster}:${ownerId}` }
    let ended = false
    let unsubscribe: (() => void) | null = null

    const restore = async () => {
      try {
        await persistQueryClientRestore(options)
      } catch {
        // An unreadable cache was already discarded: start empty.
      }
      if (ended) {
        client.clear()
        return
      }

      unsubscribe = persistQueryClientSubscribe(options)
      setRestoredClient(client)
    }
    void restore()

    return () => {
      ended = true
      // Cleared while still subscribed, so the emptied cache is what ends up on disk.
      client.clear()
      unsubscribe?.()
      onSessionEnd?.()
    }
  }, [client, ownerId, persister, maxAge, buster, onSessionEnd])

  return (
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={ownerId !== null && restoredClient !== client}>
        <Fragment key={id}>{children}</Fragment>
      </IsRestoringProvider>
    </QueryClientProvider>
  )
}

export default SessionQueryProvider
