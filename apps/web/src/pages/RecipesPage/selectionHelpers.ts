export const toggleId = (
  current: ReadonlySet<string>,
  id: string
): ReadonlySet<string> => {
  const next = new Set(current)
  if (next.has(id)) next.delete(id)
  else next.add(id)

  return next
}

/** The same set when nothing changed, so React can skip the re-render. */
export const pruneSelection = (
  current: ReadonlySet<string>,
  availableIds: readonly string[]
): ReadonlySet<string> => {
  if (current.size === 0) return current
  const available = new Set(availableIds)
  const kept = [...current].filter((id) => available.has(id))

  return kept.length === current.size ? current : new Set(kept)
}
