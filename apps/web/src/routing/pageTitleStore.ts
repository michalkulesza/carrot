// Override titles pushed by `usePageTitle`; the topmost one replaces the route's title.

interface TitleEntry {
  id: number
  title: string
}

let entries: TitleEntry[] = []
let nextId = 1
let snapshot: string | null = null
const listeners = new Set<() => void>()

const publish = () => {
  snapshot = entries[entries.length - 1]?.title ?? null
  listeners.forEach((listener) => listener())
}

/** Adds an override title; returns the function that removes it. */
export const pushPageTitle = (title: string) => {
  const entry = { id: nextId++, title }
  entries = [...entries, entry]
  publish()

  return () => {
    entries = entries.filter((candidate) => candidate.id !== entry.id)
    publish()
  }
}

export const subscribePageTitle = (listener: () => void) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export const getPageTitleOverride = () => snapshot
