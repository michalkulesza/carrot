import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, isTransientError } from '@carrot/shared/api/errors'
import type { AuthUser } from '@carrot/shared/types'
import {
  claimForUser,
  createPendingAppleLogin,
  isExpired,
  markOffered,
  releaseOnSignOut,
  type PendingAppleLogin,
} from '@carrot/shared/utils/pendingAppleLogin'
import { analytics } from '@carrot/shared/analytics'
import { mobileClient } from '../api/client'

// What screens may see: never the token, which stays in this hook's memory only.
export type PendingApple = Omit<PendingAppleLogin, 'token'>

interface PendingAppleDeps {
  user: AuthUser | null
  storeSession: (accessToken: string) => Promise<void>
  setOnboarding: (value: boolean) => void
  refreshUser: () => Promise<void>
}

const pendingInvalid = () => new ApiError('APPLE_PENDING_INVALID', 400)

const publicView = ({ token: _token, ...rest }: PendingAppleLogin): PendingApple => rest

export const usePendingApple = ({ user, storeSession, setOnboarding, refreshUser }: PendingAppleDeps) => {
  const [pending, setPending] = useState<PendingAppleLogin | null>(null)
  // Async flows read the latest value here instead of a stale closure.
  const pendingRef = useRef<PendingAppleLogin | null>(null)
  const userRef = useRef<AuthUser | null>(user)
  userRef.current = user
  const userId = user?.id ?? null

  const pendingApple = useMemo(() => (pending ? publicView(pending) : null), [pending])

  const update = useCallback((next: PendingAppleLogin | null) => {
    pendingRef.current = next
    setPending(next)
  }, [])

  // The account that signs in after the Apple login owns it; signing out of that account drops it.
  useEffect(() => {
    if (userId) update(claimForUser(pendingRef.current, userId))
    else update(releaseOnSignOut(pendingRef.current))
  }, [userId, update])

  const startPending = useCallback(
    (result: { pendingToken: string; email: string | null; canCreate: boolean }) =>
      update(createPendingAppleLogin(result, Date.now())),
    [update],
  )

  const dismissPendingApple = useCallback(() => update(null), [update])

  const markAppleLinkOffered = useCallback(() => {
    if (pendingRef.current) update(markOffered(pendingRef.current))
  }, [update])

  const completeAppleSignup = useCallback(async (): Promise<void> => {
    const current = pendingRef.current
    if (!current || isExpired(current, Date.now())) throw pendingInvalid()

    const result = await mobileClient.completeAppleSignup(current.token)

    setOnboarding(true)
    try {
      await storeSession(result.access_token)
    } catch (e) {
      setOnboarding(false)
      throw e
    }
    analytics.track('sign_up_completed', { sign_up_method: 'apple' })
    // Only now, so the choice screen doesn't flash back while the session is being stored.
    update(null)
  }, [setOnboarding, storeSession, update])

  // False when the account changed meanwhile, so nothing may be reported to whoever is signed in now.
  const linkPendingApple = useCallback(async (): Promise<boolean> => {
    const current = pendingRef.current
    const me = userRef.current
    if (!current || !me || current.ownerId !== me.id) return false
    if (isExpired(current, Date.now())) {
      update(null)
      throw pendingInvalid()
    }

    const hadApple = me.apple_account === true
    // Ignore the outcome when another account is signed in by the time the request ends.
    const stillCurrent = () => userRef.current?.id === me.id && pendingRef.current?.token === current.token

    try {
      await mobileClient.connectPendingApple(current.token)
    } catch (e) {
      if (!stillCurrent()) return false
      if (isTransientError(e)) throw e

      let linkedByLostResponse = false
      if (e instanceof ApiError && (e.code ?? e.message) === 'APPLE_PENDING_INVALID') {
        // The first response may have been lost after the server linked it.
        const fresh = await mobileClient.getMe().catch(() => null)
        linkedByLostResponse = fresh?.apple_account === true && !hadApple
      }
      if (!stillCurrent()) return false
      if (!linkedByLostResponse) {
        update(null)
        throw e
      }
    }

    if (!stillCurrent()) return false

    await refreshUser()
    if (!stillCurrent()) return false

    update(null)

    return true
  }, [refreshUser, update])

  return {
    pendingApple,
    startPending,
    dismissPendingApple,
    markAppleLinkOffered,
    completeAppleSignup,
    linkPendingApple,
  }
}
