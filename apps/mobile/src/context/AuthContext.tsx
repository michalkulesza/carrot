import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import * as Sentry from '@sentry/react-native'
import { mobileClient, setToken, setUnauthorizedHandler, updateMyNickname } from '../api/client'
import { signInWithApple } from '../utils/appleAuth'
import { revokeGoogleSignin, signInWithGoogle } from '../utils/googleAuth'
import { analytics, isAnalyticsConsentGranted, subscribeAnalyticsConsent } from '@carrot/shared/analytics'
import type { AuthUser } from '@carrot/shared/types'
import i18n from '../i18n'
import { clearLastUser, writeLastUser } from '../storage/lastUser'
import { sessionTokenStore } from '../utils/sessionToken'
import { useSessionRenewal } from '../hooks/useSessionRenewal'
import { useSessionRestore } from './useSessionRestore'
import { usePendingApple, type PendingApple } from './usePendingApple'
import { clearPendingShareImports } from '../utils/pendingShareImports'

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
  loginWithApple: () => Promise<{ status: 'signed_in'; isNewUser: boolean } | { status: 'account_choice' }>
  // The pending Apple login without its token, which stays inside AuthProvider.
  pendingApple: PendingApple | null
  completeAppleSignup: () => Promise<void>
  linkPendingApple: () => Promise<boolean>
  dismissPendingApple: () => void
  markAppleLinkOffered: () => void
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
  // Set only for a user the server confirmed this session (not the cached one): renewing swaps the token a launch retry may still use.
  const [confirmedUserId, setConfirmedUserId] = useState<string | null>(null)
  const [signupEmail, setSignupEmail] = useState<string | null>(null)
  const [signupToken, setSignupToken] = useState<string | null>(null)
  const [onboarding, setOnboarding] = useState(false)
  const [onboardingSummary, setOnboardingSummary] = useState<OnboardingSummary | null>(null)
  const userIdRef = useRef<string | null>(null)
  userIdRef.current = user?.id ?? null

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
      // Synchronous so requests fired right after this no longer carry the dead token.
      setToken(null)
      setUser(null)
      setConfirmedUserId(null)
      setOnboarding(false)
      analytics.reset()
      void sessionTokenStore.clear()
      void clearLastUser()
    }

    setUnauthorizedHandler(handleUnauthorized)
    return () => setUnauthorizedHandler(null)
  }, [])

  const applyUser = useCallback((me: AuthUser | null, fromCache = false) => {
    setUser(me)
    syncAnalyticsUser(me)
    if (!me || fromCache) return

    setConfirmedUserId(me.id)
    void writeLastUser(me)
  }, [])

  const { loading } = useSessionRestore({
    onUser: applyUser,
    onSignedOut: () => {
      setUser(null)
      setConfirmedUserId(null)
      void clearLastUser()
      void sessionTokenStore.clear()
    },
    onNoToken: async () => {
      try {
        const pendingRaw = await SecureStore.getItemAsync(PENDING_SIGNUP_KEY)
        if (!pendingRaw) return

        const pending = JSON.parse(pendingRaw) as PendingSignup
        setSignupEmail(pending.email)
        setSignupToken(pending.token ?? null)
      } catch {
        // An unreadable pending signup just means starting the sign-up again.
      }
    },
  })

  useSessionRenewal(confirmedUserId ?? undefined)

  const storeSession = useCallback(async (accessToken: string): Promise<void> => {
    await sessionTokenStore.save(accessToken)

    const me = await mobileClient.getMe()
    applyUser(me)
  }, [applyUser])

  const loginWithGoogle = useCallback(async (): Promise<{ isNewUser: boolean }> => {
    const idToken = await signInWithGoogle()
    const result = await mobileClient.googleLogin(idToken)
    const isNewUser = result.is_new_user === true

    if (isNewUser) setOnboarding(true)
    await storeSession(result.access_token)
    if (isNewUser) analytics.track('sign_up_completed', { sign_up_method: 'google' })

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
    applyUser(me)
  }, [applyUser])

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
    await sessionTokenStore.clear()
    void clearLastUser()
    clearPendingShareImports()
    setUser(null)
    setConfirmedUserId(null)
    finishOnboarding()
    analytics.reset()
  }, [finishOnboarding])

  const deleteAccount = useCallback(async (): Promise<void> => {
    await mobileClient.deleteAccount()
    await revokeGoogleSignin()
    await sessionTokenStore.clear()
    void clearLastUser()
    clearPendingShareImports()
    setUser(null)
    setConfirmedUserId(null)
    finishOnboarding()
    analytics.reset()
  }, [finishOnboarding])

  const refreshUser = useCallback(async (): Promise<void> => {
    const userId = userIdRef.current
    try {
      const me = await mobileClient.getMe()
      // A late answer must not bring back an account that has since signed out.
      if (userIdRef.current !== userId) return

      applyUser(me)
    } catch {
      // Keep the previous user on a transient failure.
    }
  }, [applyUser])

  const {
    pendingApple,
    startPending,
    dismissPendingApple,
    markAppleLinkOffered,
    completeAppleSignup,
    linkPendingApple,
  } = usePendingApple({ user, storeSession, setOnboarding, refreshUser })

  const loginWithApple = useCallback(async (): Promise<
    { status: 'signed_in'; isNewUser: boolean } | { status: 'account_choice' }
  > => {
    const { identityToken, nonce, authorizationCode, fullName } = await signInWithApple()
    const result = await mobileClient.appleLogin({
      identity_token: identityToken,
      nonce,
      authorization_code: authorizationCode,
      full_name: fullName,
      confirm_new_account: true,
    })
    if (result.status === 'account_choice') {
      startPending(result)

      return { status: 'account_choice' }
    }
    const isNewUser = result.is_new_user === true

    if (isNewUser) setOnboarding(true)
    await storeSession(result.access_token)
    if (isNewUser) analytics.track('sign_up_completed', { sign_up_method: 'apple' })

    return { status: 'signed_in', isNewUser }
  }, [startPending, storeSession])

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
        pendingApple,
        completeAppleSignup,
        linkPendingApple,
        dismissPendingApple,
        markAppleLinkOffered,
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
