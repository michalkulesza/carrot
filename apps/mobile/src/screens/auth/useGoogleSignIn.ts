import { useCallback, useRef } from 'react'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'

// Shared by the welcome and Apple choice screens; reports failures through onError.
export const useGoogleSignIn = (onError: (message: string | null) => void) => {
  const { t } = useTranslation()
  const router = useRouter()
  const { loginWithGoogle } = useAuth()
  const pendingRef = useRef(false)

  return useCallback(async () => {
    if (pendingRef.current) return

    pendingRef.current = true
    onError(null)

    try {
      const { isNewUser } = await loginWithGoogle()
      if (isNewUser) router.replace('/(auth)/name')
    } catch (e) {
      const cancelled = e instanceof Error && /cancel/i.test(`${e.message} ${(e as { code?: string }).code ?? ''}`)
      if (cancelled) return

      onError(
        e instanceof Error && e.message === 'GOOGLE_DISCONNECTED'
          ? t('auth.googleDisconnectedError')
          : t('auth.googleSignInError'),
      )
    } finally {
      pendingRef.current = false
    }
  }, [loginWithGoogle, onError, router, t])
}
