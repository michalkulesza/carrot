import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { useQueryClient } from '@tanstack/react-query'
import * as Sentry from '@sentry/react-native'
import { mobileClient, setToken, setUnauthorizedHandler, updateMyNickname } from '../api/client'
import { signInWithApple } from '../utils/appleAuth'
import { revokeGoogleSignin, signInWithGoogle } from '../utils/googleAuth'
import { analytics, isAnalyticsConsentGranted, subscribeAnalyticsConsent } from '@carrot/shared/analytics'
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

export interface OnboardingSummary {
  householdName: string | null
  joined: boolean
}

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  signupEmail: string | null
  signupToken: string | null
  onboarding: boolean
  onboardingSummary: OnboardingSummary | null
  loginWithGoogle: () => Promise<{ isNewUser: boolean }>
  loginWithApple: () => Promise<{ isNewUser: boolean }>
  requestEmailCode: (email: string, options?: { resend?: boolean }) => Promise<{ codePending: boolean }>
  verifyEmailCode: (email: string, code: string) => Promise<'signed_in' | 'signup_required'>
  completeSignup: (nickname?: string) => Promise<void>
  updateNickname: (nickname: string) => Promise<void>
  setOnboardingSummary: (summary: OnboardingSummary) => void
  finishOnboarding: () => void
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
  const [onboarding, setOnboarding] = useState(false)
  const [onboardingSummary, setOnboardingSummary] = useState<OnboardingSummary | null>(null)
  const queryClient = useQueryClient()

  // Query keys aren't scoped by user, so the next account would see this one's cached (and persisted) data.
  const clearUserData = useCallback(() => queryClient.clear(), [queryClient])

  // Email is PII: it reaches Sentry only with analytics consent (id only otherwise).
  useEffect(() => {
    const apply = () => {
      if (!user) return Sentry.setUser(null)
      Sentry.setUser(isAnalyticsConsentGranted() ? { id: user.id, email: user.email } : { id: user.id })
    }
    apply()

    return subscribeAnalyticsConsent(apply)
  }, [user])

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null)
      setUser(null)
      setOnboarding(false)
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
      } catch {
        // Server/network failure: keep the stored token so the next launch can retry.
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [])

  const storeSession = useCallback(async (accessToken: string): Promise<void> => {
    await SecureStore.setItemAsync(TOKEN_KEY, accessToken)
    await writeSharedToken(accessToken)
    setToken(accessToken)

    const me = await mobileClient.getMe()
    setUser(me)
    syncAnalyticsUser(me)
  }, [])

  const loginWithGoogle = useCallback(async (): Promise<{ isNewUser: boolean }> => {
    const idToken = await signInWithGoogle()
    const result = await mobileClient.googleLogin(idToken)
    const isNewUser = result.is_new_user === true

    if (isNewUser) setOnboarding(true)
    await storeSession(result.access_token)
    if (isNewUser) analytics.track('sign_up_completed', { sign_up_method: 'google' })

    return { isNewUser }
  }, [storeSession])

  const loginWithApple = useCallback(async (): Promise<{ isNewUser: boolean }> => {
    const { identityToken, nonce, authorizationCode, fullName } = await signInWithApple()
    const result = await mobileClient.appleLogin({
      identity_token: identityToken,
      nonce,
      authorization_code: authorizationCode,
      full_name: fullName,
    })
    const isNewUser = result.is_new_user === true

    if (isNewUser) setOnboarding(true)
    await storeSession(result.access_token)
    if (isNewUser) analytics.track('sign_up_completed', { sign_up_method: 'apple' })

    return { isNewUser }
  }, [storeSession])

  const requestEmailCode = useCallback(
    async (email: string, options?: { resend?: boolean }): Promise<{ codePending: boolean }> => {
      const { codePending } = await mobileClient.requestEmailCode(email, { ...options, locale: i18n.language })
      const pending: PendingSignup = { email, token: null }

      setSignupEmail(email)
      setSignupToken(null)
      await SecureStore.setItemAsync(PENDING_SIGNUP_KEY, JSON.stringify(pending))

      return { codePending }
    },
    [],
  )

  const verifyEmailCode = useCallback(
    async (email: string, code: string): Promise<'signed_in' | 'signup_required'> => {
      try {
        const result = await mobileClient.verifyEmailCode(email, code)

        if (result.status === 'signed_in') {
          await storeSession(result.accessToken)
          await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY)
          setSignupEmail(null)
          setSignupToken(null)

          return 'signed_in'
        }

        const pending: PendingSignup = { email, token: result.token }

        setSignupEmail(email)
        setSignupToken(result.token)
        await SecureStore.setItemAsync(PENDING_SIGNUP_KEY, JSON.stringify(pending))

        return 'signup_required'
      } catch (e) {
        const message = e instanceof Error ? e.message : ''
        if (CLEARING_VERIFY_ERRORS.includes(message)) {
          await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY)
        }
        throw e
      }
    },
    [storeSession],
  )

  const completeSignup = useCallback(
    async (nickname?: string): Promise<void> => {
      if (!signupToken) throw new Error('No pending signup')

      const result = await mobileClient.completeSignup(signupToken, undefined, nickname)

      setOnboarding(true)
      await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY)
      await storeSession(result.access_token)
      analytics.track('sign_up_completed', { sign_up_method: 'email' })
      setSignupEmail(null)
      setSignupToken(null)
    },
    [signupToken, storeSession],
  )

  const updateNickname = useCallback(async (nickname: string): Promise<void> => {
    await updateMyNickname(nickname)
    const me = await mobileClient.getMe()
    setUser(me)
  }, [])

  const finishOnboarding = useCallback(() => {
    setOnboarding(false)
    setOnboardingSummary(null)
  }, [])

  const clearPendingSignup = useCallback(async (): Promise<void> => {
    setSignupEmail(null)
    setSignupToken(null)
    await SecureStore.deleteItemAsync(PENDING_SIGNUP_KEY)
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    // Throws on network/5xx: keep the user signed in so the server session isn't orphaned.
    await mobileClient.logout()
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    await clearSharedToken()
    clearPendingShareImports()
    setToken(null)
    setUser(null)
    finishOnboarding()
    clearUserData()
    analytics.reset()
  }, [clearUserData, finishOnboarding])

  const deleteAccount = useCallback(async (): Promise<void> => {
    await mobileClient.deleteAccount()
    await revokeGoogleSignin()
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    await clearSharedToken()
    clearPendingShareImports()
    setToken(null)
    setUser(null)
    finishOnboarding()
    clearUserData()
    analytics.reset()
  }, [clearUserData, finishOnboarding])

  const refreshUser = useCallback(async (): Promise<void> => {
    try {
      const me = await mobileClient.getMe()
      setUser(me)
      syncAnalyticsUser(me)
    } catch {
      // Keep the previous user on a transient failure.
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signupEmail,
        signupToken,
        onboarding,
        onboardingSummary,
        loginWithGoogle,
        loginWithApple,
        requestEmailCode,
        verifyEmailCode,
        completeSignup,
        updateNickname,
        setOnboardingSummary,
        finishOnboarding,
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
