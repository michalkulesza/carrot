import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import * as Sentry from '@sentry/react'
import { useQueryClient } from '@tanstack/react-query'
import { analytics } from '@carrot/shared/analytics'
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

const syncSentryUser = (u: AuthUser | null) => {
  Sentry.setUser(u ? { id: u.id, email: u.email } : null)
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

const PENDING_SIGNUP_KEY = 'pk_pending_signup'

interface PendingSignup {
  email: string
  token: string | null
}

const CLEARING_VERIFY_ERRORS = [
  'SIGNUP_CODE_EXPIRED',
  'SIGNUP_CODE_TOO_MANY_ATTEMPTS',
]

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  signupEmail: string | null
  signupToken: string | null
  signupCodePending: boolean
  login: (email: string, password: string) => Promise<void>
  loginWithGoogle: (idToken: string) => Promise<void>
  requestSignupCode: (
    email: string,
    options?: { resend?: boolean }
  ) => Promise<{ codePending: boolean }>
  verifySignupCode: (email: string, code: string) => Promise<'signed_in' | 'signup_required'>
  completeSignup: (password: string, nickname?: string) => Promise<void>
  clearPendingSignup: () => void
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const loadPendingSignup = (): PendingSignup | null => {
  const raw = localStorage.getItem(PENDING_SIGNUP_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as PendingSignup
  } catch {
    return null
  }
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [signupEmail, setSignupEmail] = useState<string | null>(null)
  const [signupToken, setSignupToken] = useState<string | null>(null)
  const [signupCodePending, setSignupCodePending] = useState(false)
  const queryClient = useQueryClient()

  // Query keys aren't scoped by user, so the next account would see this one's cached data.
  const clearUserData = useCallback(() => queryClient.clear(), [queryClient])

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
    getMe().then((u) => {
      setUser(u)
      syncSentryUser(u)
      syncAnalyticsUser(u)

      if (!u) {
        const pending = loadPendingSignup()
        if (pending) {
          setSignupEmail(pending.email)
          setSignupToken(pending.token ?? null)
        }
      }
      setLoading(false)
    })
  }, [])

  const refreshUser = useCallback(async () => {
    const u = await getMe()
    setUser(u)
    syncSentryUser(u)
    syncAnalyticsUser(u)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    await apiLogin(email, password)

    const u = await getMe()
    setUser(u)
    syncSentryUser(u)
    syncAnalyticsUser(u)
  }, [])

  const loginWithGoogle = useCallback(async (idToken: string) => {
    const { isNewUser } = await apiLoginWithGoogle(idToken)

    const u = await getMe()
    setUser(u)
    syncSentryUser(u)
    syncAnalyticsUser(u)
    if (isNewUser)
      analytics.track('sign_up_completed', { sign_up_method: 'google' })
  }, [])

  const requestSignupCode = useCallback(
    async (email: string, options?: { resend?: boolean }) => {
      const { codePending } = await apiRequestSignupCode(email, {
        ...options,
        locale: i18n.language,
      })
      setSignupEmail(email)
      setSignupToken(null)
      setSignupCodePending(codePending)
      const pending: PendingSignup = { email, token: null }
      localStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(pending))

      return { codePending }
    },
    []
  )

  const verifySignupCode = useCallback(async (email: string, code: string) => {
    try {
      const result = await apiVerifySignupCode(email, code)

      if (result.status === 'signed_in') {
        // The email already had an account: the response set the auth cookie.
        localStorage.removeItem(PENDING_SIGNUP_KEY)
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
      const pending: PendingSignup = { email, token: result.token }
      localStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(pending))

      return 'signup_required'
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (CLEARING_VERIFY_ERRORS.includes(message)) {
        localStorage.removeItem(PENDING_SIGNUP_KEY)
      }
      throw err
    }
  }, [])

  const completeSignup = useCallback(
    async (password: string, nickname?: string) => {
      if (!signupToken) throw new Error('No pending signup')
      await apiCompleteSignup(signupToken, password, nickname)
      localStorage.removeItem(PENDING_SIGNUP_KEY)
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
    localStorage.removeItem(PENDING_SIGNUP_KEY)
  }, [])

  const logout = useCallback(async () => {
    await apiLogout()
    setUser(null)
    clearUserData()
    syncSentryUser(null)
    analytics.reset()
  }, [clearUserData])

  const value = useMemo(
    () => ({
      user,
      loading,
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
      refreshUser,
    }),
    [
      user,
      loading,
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
