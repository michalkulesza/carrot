import { useCallback, useRef, useState } from 'react'
import { BackHandler } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { setAiConsentScreenOpen } from '../../lib/aiConsentScreen'

export type AiConsentVariant = 'onboarding' | 'root'

type Choice = 'agree' | 'decline'

export const useAiConsentChoice = (variant: AiConsentVariant) => {
  const { t } = useTranslation()
  const router = useRouter()
  const { consent, setConsent } = useAiConsent()
  const [isMandatory] = useState(() => variant === 'onboarding' || consent === null)
  const [pendingChoice, setPendingChoice] = useState<Choice | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isSubmittingRef = useRef(false)

  useFocusEffect(
    useCallback(() => {
      setAiConsentScreenOpen(true)
      const subscription = isMandatory ? BackHandler.addEventListener('hardwareBackPress', () => true) : null

      return () => {
        setAiConsentScreenOpen(false)
        subscription?.remove()
      }
    }, [isMandatory]),
  )

  const leave = useCallback(() => {
    if (variant === 'onboarding') router.replace('/(auth)/all-set')
    else if (router.canGoBack()) router.back()
    else router.replace('/(tabs)')
  }, [router, variant])

  const submit = useCallback(
    async (granted: boolean) => {
      if (isSubmittingRef.current) return

      isSubmittingRef.current = true
      setPendingChoice(granted ? 'agree' : 'decline')
      setError(null)

      try {
        if (consent !== granted) await setConsent(granted)
        // Stays "submitting" after leaving so a tap during the transition can't navigate twice.
        leave()
      } catch {
        setError(t('aiConsent.saveError'))
        setPendingChoice(null)
        isSubmittingRef.current = false
      }
    },
    [consent, setConsent, leave, t],
  )

  const handleAgree = useCallback(() => submit(true), [submit])
  const handleNotNow = useCallback(() => submit(false), [submit])

  return { pendingChoice, error, handleAgree, handleNotNow }
}
