import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQueryClient } from '@tanstack/react-query'
import * as Sentry from '@sentry/react-native'
import { mobileClient, setToken, setUnauthorizedHandler } from '../api/client'
import { revokeGoogleSignin, signInWithGoogle } from '../utils/googleAuth'
import { analytics } from '@carrot/shared/analytics'
import type { AuthUser } from '@carrot/shared/types'
import i18n from '../i18n'
import { clearSharedToken, writeSharedToken } from '../utils/sharedAuthToken'
import { clearPendingShareImports } from '../utils/pendingShareImports'

const TOKEN_KEY = 'pk_auth_token'
const PENDING_SIGNUP_KEY = 'pk_pending_signup'

interface PendingSignup {
  email: string
  token: string | null
}

const CLEARING_VERIFY_ERRORS = ['SIGNUP_CODE_EXPIRED', 'SIGNUP_CODE_TOO_MANY_ATTEMPTS']

const syncAnalyticsUser = (user: AuthUser | null) => {
  if (!user) return

  analytics.identify(user.id)
  analytics.setProfile({
    language: i18n.language,
    platform: Platform.OS,
    household_member: user.active_household_id !== null,
  })
}

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  signupEmail: string | null
  signupToken: string | null
  signupCodePending: boolean
  login: (email: string, password: string) => Promise<void>
  loginWithGoogle: () => Promise<void>
  requestSignupCode: (email: string, options?: { resend?: boolean }) => Promise<{ codePending: boolean }>
  verifySignupCode: (email: string, code: string) => Promise<void>
  completeSignup: (password: string, nickname?: string) => Promise<void>
  clearPendingSignup: () => Promise<void>
  logout: () => Promise<void>
  deleteAccount: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [signupEmail, setSignupEmail] = useState<string | null>(null)
  const [signupToken, setSignupToken] = useState<string | null>(null)
  const [signupCodePending, setSignupCodePending] = useState(false)
  const queryClient = useQueryClient()

  // Query keys aren't scoped by user, so the next account would see this one's cached (and persisted) data.
  const clearUserData = useCallback(() => queryClient.clear(), [queryClient])

  useEffect(() => {
    Sentry.setUser(user ? { id: user.id, email: user.email } : null)
  }, [user])

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null)
      setUser(null)
      clearUserData()
      analytics.reset()
      void SecureStore.deleteItemAsync(TOKEN_KEY)
      void clearSharedToken()
    }

    setUnauthorizedHandler(handleUnauthorized)
    return () => setUnauthorizedHandler(null)
  }, [clearUserData])

  useEffect(() => {
    const init = async () => {
      try {
        const stored = await SecureStore.getItemAsync(TOKEN_KEY)
        if (stored) {
          setToken(stored)
          void writeSharedToken(stored)
          const me = await mobileClient.getMe()
          setUser(me)
          syncAnalyticsUser(me)
          if (!me) {
            await SecureStore.deleteItemAsync(TOKEN_KEY)
            await clearSharedToken()
            setToken(null)
          }
        }
        if (!stored) {
          const pendingRaw = await SecureStore.getItemAsync(PENDING_SIGNUP_KEY)
          if (pendingRaw) {
            const pending = JSON.parse(pendingRaw) as PendingSignup
            setSignupEmail(pending.email)
            setSignupToken(pending.token ?? null)
          }
        }
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [])

  const login = useCallback(async (email: string, password: string): Promise<void> => {
    const result = await mobileClient.login(email, password)
    if (result?.access_token) {
      await SecureStore.setItemAsync(TOKEN_KEY, result.access_token)
      await writeSharedToken(result.access_token)
      setToken(result.access_token)
    }
    const me = await mobileClient.getMe()
    setUser(me)
    syncAnalyticsUser(me)
  }, [])

  const loginWithGoogle = useCallback(async (): Promise<void> => {
    const idToken = await signInWithGoogle()
    const result = await mobileClient.googleLogin(idToken)
    await SecureStore.setItemAsync(TOKEN_KEY, result.access_token)
    await writeSharedToken(result.access_token)
    setToken(result.access_token)
    const me = await mobileClient.getMe()
    setUser(me)
    syncAnalyticsUser(me)
    if (result.is_new_user) analytics.track('sign_up_completed', { sign_up_method: 'google' })
  }, [])

  const requestSignupCode = useCallback(
    async (email: string, options?: { resend?: boolean }): Promise<{ codePending: boolean }> => {
      const { codePending } = await mobileClient.requestSignupCode(email, { ...options, locale: i18n.language })
      setSignupEmail(email)
      setSignupToken(null)
      setSignupCodePending(codePending)
      const pending: PendingSignup = { email, token: null }
      await SecureStore.setItemAsync(PENDING_SIGNUP_KEY, JSON.stringify(pending))
      return { codePending }
    },
    [],
  )

  const verifySignupCode = useCallback(async (email: string, code: string): Promise<void> => {
    try {
      const { token } = await mobileClient.verifySignupCode(email, code)
      setSignupEmail(email)
      setSignupToken(token)
      setSignupCodePending(false)
      const pending: PendingSignup = { email, token }
      await SecureStore.setItemAsync(PENDING_SIGNUP_KEY, JSON.stringify(pending))
    } catch (e) {
      const message = e instanceof Error ? e.message : ''
      if (CLEARING_VERIFY_ERRORS.includes(message)) {
        await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY)
      }
      throw e
    }
  }, [])

  const completeSignup = useCallback(async (password: string, nickname?: string): Promise<void> => {
    if (!signupToken) throw new Error('No pending signup')
    const result = await mobileClient.completeSignup(signupToken, password, nickname)
    await SecureStore.setItemAsync(TOKEN_KEY, result.access_token)
    await writeSharedToken(result.access_token)
    setToken(result.access_token)
    await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY)
    const me = await mobileClient.getMe()
    setUser(me)
    syncAnalyticsUser(me)
    analytics.track('sign_up_completed', { sign_up_method: 'email' })
    setSignupEmail(null)
    setSignupToken(null)
    setSignupCodePending(false)
  }, [signupToken])

  const clearPendingSignup = useCallback(async (): Promise<void> => {
    setSignupEmail(null)
    setSignupToken(null)
    setSignupCodePending(false)
    await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY)
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    await mobileClient.logout().catch(() => {})
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    await clearSharedToken()
    clearPendingShareImports()
    setToken(null)
    setUser(null)
    clearUserData()
    analytics.reset()
  }, [clearUserData])

  const deleteAccount = useCallback(async (): Promise<void> => {
    await mobileClient.deleteAccount()
    await revokeGoogleSignin()
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    await clearSharedToken()
    clearPendingShareImports()
    setToken(null)
    setUser(null)
    clearUserData()
    analytics.reset()
  }, [clearUserData])

  const refreshUser = useCallback(async (): Promise<void> => {
    const me = await mobileClient.getMe()
    setUser(me)
    syncAnalyticsUser(me)
  }, [])

  return (
    <AuthContext.Provider
      value={{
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
        deleteAccount,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
