export type LiveChannel = 'recipes' | 'mealPlan' | 'shoppingList' | 'importJobs'

export type LiveEvent = {
  channel: LiveChannel
  type?: string
  event?: string
  [key: string]: unknown
}

type LiveListener = {
  onEvent: (event: LiveEvent, id?: number) => void
  onResubscribe?: () => void
}

type LiveTransportHandlers = {
  onEvent: (event: LiveEvent, id?: number) => void
  onResubscribe: () => void
  /** The transport gave up (forbidden/not found); it is closed until restart() or a new subscribe. */
  onTerminated: () => void
}

export type LiveTransport = {
  open: (handlers: LiveTransportHandlers, getLastEventId: () => number | undefined) => () => void
}

const IMPORT_SNAPSHOT_EVENT = 'import_jobs.snapshot'
const REPLAYED_SHOPPING_TYPES = new Set(['list_snapshot', 'presence'])

type LiveEventHubOptions = {
  /** A listener threw; other listeners and the stream keep running. */
  onListenerError?: (error: unknown) => void
}

export const createLiveEventHub = (transport: LiveTransport, { onListenerError }: LiveEventHubOptions = {}) => {
  const listeners: Record<LiveChannel, Set<LiveListener>> = {
    recipes: new Set(),
    mealPlan: new Set(),
    shoppingList: new Set(),
    importJobs: new Set(),
  }
  const replayedShoppingEvents = new Map<string, LiveEvent>()
  let closeTransport: (() => void) | null = null
  let lastImportEventId: number | undefined
  let importSnapshotSeen = false

  const listenerCount = () => Object.values(listeners).reduce((total, set) => total + set.size, 0)

  const dispatch = (event: LiveEvent, id?: number) => {
    const channelListeners = listeners[event.channel]
    if (!channelListeners) return

    if (event.channel === 'importJobs') {
      if (id !== undefined) lastImportEventId = id
      if (event.event === IMPORT_SNAPSHOT_EVENT) importSnapshotSeen = true
    }
    if (event.channel === 'shoppingList' && event.type && REPLAYED_SHOPPING_TYPES.has(event.type)) {
      replayedShoppingEvents.set(event.type, event)
    }

    channelListeners.forEach((listener) => guard(() => listener.onEvent(event, id)))
  }

  const guard = (fn: () => void) => {
    try {
      fn()
    } catch (error) {
      onListenerError?.(error)
    }
  }

  const notifyResubscribe = () => {
    Object.values(listeners).forEach((set) => set.forEach((listener) => guard(() => listener.onResubscribe?.())))
  }

  const open = () => {
    closeTransport = transport.open(
      { onEvent: dispatch, onResubscribe: notifyResubscribe, onTerminated: terminate },
      () => lastImportEventId,
    )
  }

  // Close the dead transport but keep listeners: the next subscribe (or restart) reopens it.
  const terminate = () => {
    closeTransport?.()
    closeTransport = null
  }

  const shutdown = () => {
    closeTransport?.()
    closeTransport = null
    replayedShoppingEvents.clear()
    lastImportEventId = undefined
    importSnapshotSeen = false
  }

  const restart = () => {
    closeTransport?.()
    importSnapshotSeen = false
    open()
    notifyResubscribe()
  }

  /** Drops the connection and its resume state, then reconnects (e.g. after the active household changed). */
  const restartStream = () => {
    if (listenerCount() === 0) return
    closeTransport?.()
    closeTransport = null
    replayedShoppingEvents.clear()
    lastImportEventId = undefined
    importSnapshotSeen = false
    open()
    notifyResubscribe()
  }

  const subscribe = (
    channel: LiveChannel,
    onEvent: (event: LiveEvent, id?: number) => void,
    onResubscribe?: () => void,
  ): (() => void) => {
    const listener: LiveListener = { onEvent, onResubscribe }
    listeners[channel].add(listener)

    if (!closeTransport) open()
    else if (channel === 'importJobs' && importSnapshotSeen) restart()
    else if (channel === 'shoppingList') replayedShoppingEvents.forEach((event) => onEvent(event))

    return () => {
      if (!listeners[channel].delete(listener)) return
      if (listenerCount() === 0) shutdown()
    }
  }

  return { subscribe, restart: restartStream }
}
