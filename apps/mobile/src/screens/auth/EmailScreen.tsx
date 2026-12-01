import { useCallback, useMemo, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { AppText, Button, TextField } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import AuthStep from './AuthStep'
import StepHeader from './StepHeader'
import { isValidEmail, normalizeEmail } from './helpers'

const EmailScreen = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { requestEmailCode } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = useRef(false)

  const canSubmit = useMemo(() => isValidEmail(email), [email])

  const handleChangeText = useCallback((value: string) => {
    setEmail(value)
    setError(null)
  }, [])

  const handleBack = useCallback(() => router.back(), [router])

  const handleSubmit = useCallback(async () => {
    if (pending.current || !canSubmit) return

    pending.current = true
    setError(null)

    try {
      await requestEmailCode(normalizeEmail(email))
      router.push('/(auth)/verify')
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('onboarding.email.sendError'))
    } finally {
      pending.current = false
    }
  }, [canSubmit, email, requestEmailCode, router, t])

  return (
    <AuthStep>
      <StepHeader title={t('onboarding.welcome.email')} onBack={handleBack} />
      <AppText variant="subtitle" tone="glassTextSecondary">
        {t('onboarding.email.body')}
      </AppText>
      <TextField
        variant="glass"
        value={email}
        onChangeText={handleChangeText}
        onSubmitEditing={handleSubmit}
        error={error}
        placeholder={t('onboarding.email.placeholder')}
        accessibilityLabel={t('auth.email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        autoFocus
      />
      <Button
        label={t('onboarding.email.send')}
        surface="glass"
        size="xl"
        radiusKey="option"
        disabled={!canSubmit}
        fullWidth
        onPress={handleSubmit}
      />
    </AuthStep>
  )
}

export default EmailScreen
