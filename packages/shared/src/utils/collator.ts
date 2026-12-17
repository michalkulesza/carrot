const collators = new Map<string, Intl.Collator>()

/** Cached, accent-insensitive, natural-number collator keyed by language (browser default when omitted). */
export const getCollator = (language?: string): Intl.Collator => {
  const key = language ?? ''
  let collator = collators.get(key)
  if (!collator) {
    try {
      collator = new Intl.Collator(language || undefined, { sensitivity: 'base', numeric: true })
    } catch {
      collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })
    }
    collators.set(key, collator)
  }

  return collator
}
