import { useCallback, useEffect, useId, useSyncExternalStore } from 'react'

// Sheets and menus currently on screen, so a sheet that opens by itself never covers one the user opened.
const openIds = new Set<string>()
const listeners = new Set<() => void>()

const setOpen = (id: string, open: boolean) => {
  if (openIds.has(id) === open) return

  if (open) openIds.add(id)
  else openIds.delete(id)
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => openIds.size > 0

export const useIsOverlayOpen = () => useSyncExternalStore(subscribe, getSnapshot)

/** Returns a setter that reports whether the calling overlay is on screen; unmounting reports it closed. */
export const useReportOverlay = () => {
  const id = useId()

  useEffect(() => () => setOpen(id, false), [id])

  return useCallback((open: boolean) => setOpen(id, open), [id])
}
