import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import * as Sentry from '@sentry/react'
import { useQueryClient } from '@tanstack/react-query'
import {
  analytics,
  isAnalyticsConsentGranted,
  subscribeAnalyticsConsent,
} from '@carrot/shared/analytics'
import i18n from '../i18n'
import {
  getMe,
  login as apiLogin,
  loginWithGoogle as apiLoginWithGoogle,
  logout as apiLogout,
  requestSignupCode as apiRequestSignupCode,
  verifySignupCode as apiVerifySignupCode,
  completeSignup as apiCompleteSignup,
  type AuthUser,
} from '../api/auth'
import { setUnauthorizedHandler } from '../api/client'
import { clearUserStorage } from '../utils/userStorage'
import {
  clearPendingSignupStorage,
  loadPendingSignup,
  savePendingSignup,
} from '../utils/pendingSignup'

const AUTH_CHANNEL = 'carrot-auth'
type AuthBroadcast = 'login' | 'logout'

// Lets other tabs follow a sign-in/out. Receivers never re-broadcast, so it cannot loop.
let authChannel: BroadcastChannel | null = null
const getAuthChannel = (): BroadcastChannel | null => {
  if (typeof BroadcastChannel === 'undefined') return null
  authChannel ??= new BroadcastChannel(AUTH_CHANNEL)

  return authChannel
}
const broadcastAuthChange = (message: AuthBroadcast) => {
  try {
    getAuthChannel()?.postMessage(message)
  } catch {
    // Channel can be closed or unavailable; other tabs then rely on their next 401.
  }
}

let sentryUser: AuthUser | null = null

// Email is PII: it reaches Sentry (and the feedback widget prefill) only with analytics consent.
const applySentryUser = () => {
  if (!sentryUser) {
    Sentry.setUser(null)

    return
  }
  Sentry.setUser(
    isAnalyticsConsentGranted()
      ? { id: sentryUser.id, email: sentryUser.email }
      : { id: sentryUser.id }
  )
}

subscribeAnalyticsConsent(applySentryUser)

const syncSentryUser = (u: AuthUser | null) => {
  sentryUser = u
  applySentryUser()
}

const syncAnalyticsUser = (u: AuthUser | null) => {
  if (!u) return

  analytics.identify(u.id)
  analytics.setProfile({
    language: i18n.language,
    platform: 'web',
    household_member: u.active_household_id !== null,
  })
}

const CLEARING_VERIFY_ERRORS = [
  'SIGNUP_CODE_EXPIRED',
  'SIGNUP_CODE_TOO_MANY_ATTEMPTS',
]

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  loadError: boolean
  retryLoad: () => void
  signupEmail: string | null
  signupToken: string | null
  signupCodePending: boolean
  login: (email: string, password: string) => Promise<void>
  loginWithGoogle: (idToken: string) => Promise<void>
  requestSignupCode: (
    email: string,
    options?: { resend?: boolean }
  ) => Promise<{ codePending: boolean }>
  verifySignupCode: (
    email: string,
    code: string
  ) => Promise<'signed_in' | 'signup_required'>
  completeSignup: (nickname?: string) => Promise<void>
  clearPendingSignup: () => void
  logout: () => Promise<void>
  /** Drops the local session without calling the server (e.g. after the account was deleted). */
  endLocalSession: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [signupEmail, setSignupEmail] = useState<string | null>(null)
  const [signupToken, setSignupToken] = useState<string | null>(null)
  const [signupCodePending, setSignupCodePending] = useState(false)
  const queryClient = useQueryClient()

  // Query keys aren't scoped by user, so the next account would see this one's cached data.
  const clearUserData = useCallback(() => {
    queryClient.clear()
    clearUserStorage()
  }, [queryClient])

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null)
      clearUserData()
      syncSentryUser(null)
      analytics.reset()
    }

    setUnauthorizedHandler(handleUnauthorized)

    return () => setUnauthorizedHandler(null)
  }, [clearUserData])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const u = await getMe()
        if (cancelled) return
        setUser(u)
        syncSentryUser(u)
        syncAnalyticsUser(u)

        if (!u) {
          const pending = loadPendingSignup()
          if (pending) {
            setSignupEmail(pending.email)
            setSignupToken(pending.token)
          }
        }
        setLoadError(false)
      } catch {
        // Network/server failure is not "signed out": offer a retry instead of redirecting to login.
        if (!cancelled) setLoadError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()

    return () => {
      cancelled = true
    }
  }, [loadAttempt])

  const retryLoad = useCallback(() => {
    setLoadError(false)
    setLoading(true)
    setLoadAttempt((n) => n + 1)
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const u = await getMe()
      setUser(u)
      syncSentryUser(u)
      syncAnalyticsUser(u)
    } catch {
      // Keep the previous user on a transient failure; a real 401 is handled by the unauthorized handler.
    }
  }, [])

  // Hard guard: a repeat tap while a sign-in is running joins it instead of starting another.
  const loginInFlight = useRef<Promise<void> | null>(null)
  const runLogin = useCallback((task: () => Promise<void>) => {
    if (loginInFlight.current) return loginInFlight.current

    const p = task().finally(() => {
      loginInFlight.current = null
    })
    loginInFlight.current = p

    return p
  }, [])

  const login = useCallback(
    (email: string, password: string) =>
      runLogin(async () => {
        await apiLogin(email, password)

        const u = await getMe()
        setUser(u)
        syncSentryUser(u)
        syncAnalyticsUser(u)
        broadcastAuthChange('login')
      }),
    [runLogin]
  )

  const loginWithGoogle = useCallback(
    (idToken: string) =>
      runLogin(async () => {
        const { isNewUser } = await apiLoginWithGoogle(idToken)

        const u = await getMe()
        setUser(u)
        syncSentryUser(u)
        syncAnalyticsUser(u)
        broadcastAuthChange('login')
        if (isNewUser)
          analytics.track('sign_up_completed', { sign_up_method: 'google' })
      }),
    [runLogin]
  )

  const requestSignupCode = useCallback(
    async (email: string, options?: { resend?: boolean }) => {
      const { codePending } = await apiRequestSignupCode(email, {
        ...options,
        locale: i18n.language,
      })
      setSignupEmail(email)
      setSignupToken(null)
      setSignupCodePending(codePending)
      savePendingSignup({ email, token: null })

      return { codePending }
    },
    []
  )

  const verifySignupCode = useCallback(async (email: string, code: string) => {
    try {
      const result = await apiVerifySignupCode(email, code)

      if (result.status === 'signed_in') {
        // The email already had an account: the response set the auth cookie.
        clearPendingSignupStorage()
        const u = await getMe()
        setUser(u)
        syncSentryUser(u)
        syncAnalyticsUser(u)
        setSignupEmail(null)
        setSignupToken(null)
        setSignupCodePending(false)

        return 'signed_in'
      }

      setSignupEmail(email)
      setSignupToken(result.token)
      setSignupCodePending(false)
      savePendingSignup({ email, token: result.token })

      return 'signup_required'
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (CLEARING_VERIFY_ERRORS.includes(message)) {
        clearPendingSignupStorage()
      }
      throw err
    }
  }, [])

  const completeSignup = useCallback(
    async (nickname?: string) => {
      if (!signupToken) throw new Error('No pending signup')
      await apiCompleteSignup(signupToken, undefined, nickname)
      clearPendingSignupStorage()
      setSignupEmail(null)
      setSignupToken(null)
      setSignupCodePending(false)

      const u = await getMe()
      setUser(u)
      syncSentryUser(u)
      syncAnalyticsUser(u)
      analytics.track('sign_up_completed', { sign_up_method: 'email' })
    },
    [signupToken]
  )

  const clearPendingSignup = useCallback(() => {
    setSignupEmail(null)
    setSignupToken(null)
    setSignupCodePending(false)
    clearPendingSignupStorage()
  }, [])

  const endLocalSession = useCallback(() => {
    setUser(null)
    clearUserData()
    syncSentryUser(null)
    analytics.reset()
  }, [clearUserData])

  // Follow sign-in/out from other tabs. Logout clears local state only (no server call, no re-broadcast).
  useEffect(() => {
    const channel = getAuthChannel()
    if (!channel) return

    const handleMessage = (event: MessageEvent<AuthBroadcast>) => {
      if (event.data === 'logout') endLocalSession()
      else if (event.data === 'login') void refreshUser()
    }
    channel.addEventListener('message', handleMessage)

    return () => channel.removeEventListener('message', handleMessage)
  }, [endLocalSession, refreshUser])

  const logout = useCallback(async () => {
    // Throws on network/5xx so the caller can keep the user signed in and show an error.
    await apiLogout()
    endLocalSession()
    broadcastAuthChange('logout')
  }, [endLocalSession])

  const value = useMemo(
    () => ({
      user,
      loading,
      loadError,
      retryLoad,
      signupEmail,
      signupToken,
      signupCodePending,
      login,
      loginWithGoogle,
      requestSignupCode,
      verifySignupCode,
      completeSignup,
      clearPendingSignup,
      logout,
      endLocalSession,
      refreshUser,
    }),
    [
      user,
      loading,
      loadError,
      retryLoad,
      signupEmail,
      signupToken,
      signupCodePending,
      login,
      loginWithGoogle,
      requestSignupCode,
      verifySignupCode,
      completeSignup,
      clearPendingSignup,
      logout,
      endLocalSession,
      refreshUser,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')

  return ctx
}
