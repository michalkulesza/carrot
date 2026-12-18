// Under the server's 30 minutes, so the app never sends a token that is about to expire.
const LIFETIME_MS = 25 * 60 * 1000

export interface PendingAppleLogin {
  token: string
  email: string | null
  canCreate: boolean
  expiresAt: number
  // The account that signed in after the Apple login; null until someone does.
  ownerId: string | null
  isOffered: boolean
}

export const createPendingAppleLogin = (
  result: { pendingToken: string; email: string | null; canCreate: boolean },
  now: number,
): PendingAppleLogin => ({
  token: result.pendingToken,
  email: result.email,
  canCreate: result.canCreate,
  expiresAt: now + LIFETIME_MS,
  ownerId: null,
  isOffered: false,
})

// The first account to sign in owns the pending login; another account must never link someone else's Apple ID.
export const claimForUser = (pending: PendingAppleLogin | null, userId: string): PendingAppleLogin | null => {
  if (!pending) return null
  if (pending.ownerId === userId) return pending
  if (pending.ownerId !== null) return null

  return { ...pending, ownerId: userId }
}

// A stray 401 on the signed-out screens must not drop a login nobody has claimed yet.
export const releaseOnSignOut = (pending: PendingAppleLogin | null): PendingAppleLogin | null =>
  pending && pending.ownerId !== null ? null : pending

export const markOffered = (pending: PendingAppleLogin): PendingAppleLogin => ({ ...pending, isOffered: true })

export const isExpired = (pending: Pick<PendingAppleLogin, 'expiresAt'>, now: number): boolean => now >= pending.expiresAt

export const canOffer = (
  pending: Pick<PendingAppleLogin, 'ownerId' | 'isOffered' | 'expiresAt'> | null,
  userId: string,
  now: number,
): boolean =>
  pending !== null && pending.ownerId === userId && !pending.isOffered && !isExpired(pending, now)
