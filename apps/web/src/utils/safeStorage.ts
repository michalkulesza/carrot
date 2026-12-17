// localStorage/sessionStorage wrappers that never throw (blocked, full or unavailable storage).
type Area = 'local' | 'session'

const area = (which: Area): Storage | null => {
  try {
    return which === 'local' ? localStorage : sessionStorage
  } catch {
    return null
  }
}

export const safeGet = (key: string, which: Area = 'local'): string | null => {
  try {
    return area(which)?.getItem(key) ?? null
  } catch {
    return null
  }
}

export const safeSet = (
  key: string,
  value: string,
  which: Area = 'local'
): boolean => {
  try {
    area(which)?.setItem(key, value)

    return true
  } catch {
    return false
  }
}

export const safeRemove = (key: string, which: Area = 'local') => {
  try {
    area(which)?.removeItem(key)
  } catch {
    // Storage unavailable: nothing to remove.
  }
}

/** Parsed JSON that passes `guard`, else null (missing, unparsable or wrong shape). */
export const safeGetJSON = <T>(
  key: string,
  guard: (value: unknown) => value is T,
  which: Area = 'local'
): T | null => {
  const raw = safeGet(key, which)
  if (raw === null) return null
  try {
    const parsed: unknown = JSON.parse(raw)

    return guard(parsed) ? parsed : null
  } catch {
    return null
  }
}

export const safeSetJSON = (
  key: string,
  value: unknown,
  which: Area = 'local'
): boolean => safeSet(key, JSON.stringify(value), which)
