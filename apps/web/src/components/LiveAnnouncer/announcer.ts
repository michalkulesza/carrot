type Listener = (message: string) => void

const listeners = new Set<Listener>()
let pending: string | null = null

/**
 * Queues a polite screen-reader announcement. Safe to call from anywhere (hooks, callbacks,
 * outside React); the mounted `LiveAnnouncer` speaks it. The same text twice in a row is spoken
 * twice. If two calls land in the same moment the later one wins.
 */
export const announce = (message: string) => {
  if (!message) return
  if (listeners.size === 0) {
    pending = message

    return
  }
  listeners.forEach((listener) => listener(message))
}

export const subscribeToAnnouncements = (listener: Listener) => {
  listeners.add(listener)
  if (pending) {
    listener(pending)
    pending = null
  }

  return () => {
    listeners.delete(listener)
  }
}
