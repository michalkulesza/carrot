import { useCallback, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@carrot/shared/api/errors'
import { isExpired } from '@carrot/shared/utils/pendingAppleLogin'
import { useAuth } from '../../../context/AuthContext'
import { useTapGuard } from '../../../hooks/useTapGuard'
import { useGoogleSignIn } from '../useGoogleSignIn'

type Notice = 'expired' | 'accountExists'

const noticeFor = (error: unknown): Notice | null => {
  const code = error instanceof ApiError ? (error.code ?? error.message) : null
  if (code === 'APPLE_PENDING_INVALID') return 'expired'
  if (code === 'ACCOUNT_EXISTS') return 'accountExists'

  return null
}

export const useAppleChoice = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { user, pendingApple, completeAppleSignup, dismissPendingApple } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [creating, setCreating] = useState(false)
  // Shared by every button, so creating an account and signing in to another can't run at once.
  const busyRef = useRef(false)
  const acceptTap = useTapGuard()

  const signInWithGoogle = useGoogleSignIn(setError)

  // Past its lifetime the server would refuse the token anyway.
  const activeNotice = notice ?? (pendingApple && isExpired(pendingApple, Date.now()) ? 'expired' : null)

  const handleCreate = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    setCreating(true)
    setError(null)

    try {
      await completeAppleSignup()
      router.replace('/(auth)/name')
    } catch (e) {
      const next = noticeFor(e)
      if (next) setNotice(next)
      else setError(t('auth.appleChoice.createError'))
    } finally {
      busyRef.current = false
      setCreating(false)
    }
  }, [completeAppleSignup, router, t])

  const handleGoogle = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    try {
      await signInWithGoogle()
    } finally {
      busyRef.current = false
    }
  }, [signInWithGoogle])

  const handleEmail = useCallback(() => {
    if (!busyRef.current && acceptTap()) router.push('/(auth)/email')
  }, [acceptTap, router])

  const handleStartAgain = useCallback(() => {
    if (!acceptTap()) return

    // Keeps the notice up until this screen is gone; without it the empty screen would redirect a second time.
    setNotice(activeNotice)
    dismissPendingApple()
    router.dismissTo('/(auth)/welcome')
  }, [acceptTap, activeNotice, dismissPendingApple, router])

  return {
    isSignedIn: user !== null,
    pendingApple,
    notice: activeNotice,
    error,
    creating,
    handleCreate,
    handleEmail,
    handleGoogle,
    handleStartAgain,
  }
}
