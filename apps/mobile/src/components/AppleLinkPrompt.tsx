import { useCallback, useEffect, useRef } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useSegments } from 'expo-router'
import { ApiError, isTransientError } from '@carrot/shared/api/errors'
import { errorMessageOr } from '@carrot/shared/api/errorMessage'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import { canOffer } from '@carrot/shared/utils/pendingAppleLogin'
import { useAuth } from '../context/AuthContext'

// After someone signs in the usual way following an Apple login that matched no account, offers to link that Apple ID.
const AppleLinkPrompt = () => {
  const { t } = useTranslation()
  const { user, onboarding, pendingApple, linkPendingApple, dismissPendingApple, markAppleLinkOffered } = useAuth()
  const { isLoaded: isAnalyticsLoaded, consent: analyticsConsent } = useAnalyticsConsent()
  const { isLoaded: isAiLoaded, isUnanswered: isAiUnanswered } = useAiConsent()
  const segments = useSegments()
  const busyRef = useRef(false)
  const userIdRef = useRef<string | null>(null)
  userIdRef.current = user?.id ?? null

  // One question at a time: both consent questions come first.
  const consentsAnswered = isAnalyticsLoaded && analyticsConsent !== null && isAiLoaded && !isAiUnanswered
  const inAuthFlow = segments.some((segment) => segment === '(auth)')
  const shouldOffer =
    user !== null &&
    // Already linked to another Apple ID: the server would refuse this one.
    user.apple_account !== true &&
    !onboarding &&
    !inAuthFlow &&
    consentsAnswered &&
    canOffer(pendingApple, user.id, Date.now())

  const handleLink = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    const userId = userIdRef.current
    try {
      const linked = await linkPendingApple()
      if (linked && userIdRef.current === userId) Alert.alert(t('auth.appleLink.success'))
    } catch (e) {
      // The account changed while the request ran: the result is not for the person looking at the screen.
      if (userIdRef.current !== userId) return

      if (isTransientError(e)) {
        Alert.alert(t('auth.appleLink.title'), errorMessageOr(e, t, t('auth.appleLink.failed')), [
          { text: t('auth.appleLink.later'), style: 'cancel', onPress: dismissPendingApple },
          { text: t('common.tryAgain'), onPress: () => void handleLink() },
        ])
        return
      }

      const expired = e instanceof ApiError && (e.code ?? e.message) === 'APPLE_PENDING_INVALID'
      Alert.alert(
        t('auth.appleLink.title'),
        expired ? t('auth.appleLink.expired') : errorMessageOr(e, t, t('auth.appleLink.failed')),
      )
    } finally {
      busyRef.current = false
    }
  }, [dismissPendingApple, linkPendingApple, t])

  useEffect(() => {
    if (!shouldOffer || !pendingApple) return

    markAppleLinkOffered()
    Alert.alert(
      t('auth.appleLink.title'),
      t('auth.appleLink.body', { email: user?.email ?? '' }),
      [
        { text: t('auth.appleLink.later'), style: 'cancel', onPress: dismissPendingApple },
        { text: t('auth.appleLink.confirm'), onPress: () => void handleLink() },
      ],
      { cancelable: false },
    )
  }, [shouldOffer, pendingApple, user?.email, t, markAppleLinkOffered, dismissPendingApple, handleLink])

  return null
}

export default AppleLinkPrompt
