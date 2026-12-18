import { useEffect, useRef, useState } from 'react'

/** Structural, because the app and this package can resolve different copies of the query library. */
interface ClearableClient {
  clear: () => void
}

export interface QuerySession<TClient extends ClearableClient> {
  /** Changes whenever the client does: use it as a React key, because mounted observers stay on the client they started with. */
  id: number
  ownerId: string | null
  client: TClient
}

/**
 * Picks the query client for the signed-in user. Every account gets a client of its own, so nothing one account
 * loaded (or is still loading, or writes late from a mutation or live stream) can show under another one.
 * Signing in keeps the signed-out client: it never held anyone's data, and replacing it would remount the sign-in flow.
 */
export const nextQuerySession = <TClient extends ClearableClient>(
  current: QuerySession<TClient>,
  userId: string | null,
  createClient: () => TClient,
): QuerySession<TClient> => {
  if (current.ownerId === userId) return current
  if (current.ownerId === null) return { ...current, ownerId: userId }

  return { id: current.id + 1, ownerId: userId, client: createClient() }
}

export const useQuerySession = <TClient extends ClearableClient>(
  userId: string | null,
  createClient: () => TClient,
): QuerySession<TClient> => {
  const [session, setSession] = useState<QuerySession<TClient>>(() => ({ id: 0, ownerId: userId, client: createClient() }))

  // Switched while rendering, so no child ever renders the new user with the previous user's client.
  const next = nextQuerySession(session, userId, createClient)
  if (next !== session) setSession(next)

  const previousClientRef = useRef(next.client)
  useEffect(() => {
    const previous = previousClientRef.current
    if (previous === next.client) return

    previousClientRef.current = next.client
    previous.clear()
  }, [next.client])

  return next
}
