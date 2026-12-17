const PENDING_SIGNUP_KEY = 'pk_pending_signup'

// Server-side signup token lifetime is 24h (SIGNUP_TOKEN_LIFETIME in services/api signup/common.py).
const PENDING_SIGNUP_TTL_MS = 24 * 60 * 60 * 1000

export interface PendingSignup {
  email: string
  token: string | null
}

interface StoredPendingSignup extends PendingSignup {
  expiresAt: number
}

// The token is a bearer for completeSignup, so it lives in sessionStorage only and expires.
export const savePendingSignup = (pending: PendingSignup) => {
  try {
    const stored: StoredPendingSignup = {
      ...pending,
      expiresAt: Date.now() + PENDING_SIGNUP_TTL_MS,
    }
    sessionStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(stored))
  } catch {
    // Storage unavailable: the signup continues in memory only.
  }
}

export const clearPendingSignupStorage = () => {
  try {
    sessionStorage.removeItem(PENDING_SIGNUP_KEY)
    localStorage.removeItem(PENDING_SIGNUP_KEY) // legacy location
  } catch {
    // ignore
  }
}

export const loadPendingSignup = (): PendingSignup | null => {
  try {
    localStorage.removeItem(PENDING_SIGNUP_KEY) // migration: drop the old long-lived entry
    const raw = sessionStorage.getItem(PENDING_SIGNUP_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredPendingSignup> | null
    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt <= Date.now() ||
      (parsed.token != null && typeof parsed.token !== 'string')
    ) {
      sessionStorage.removeItem(PENDING_SIGNUP_KEY)

      return null
    }

    return { email: parsed.email, token: parsed.token ?? null }
  } catch {
    clearPendingSignupStorage()

    return null
  }
}
