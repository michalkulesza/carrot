import { useCallback, useMemo, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Button, TextField } from '../../components/ui'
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
    <AuthStep underHeader>
      <StepHeader title={t('onboarding.welcome.email')} subtitle={t('onboarding.email.body')} />
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={handleChangeText}
        onSubmitEditing={handleSubmit}
        error={error}
        placeholder={t('onboarding.email.placeholder')}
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
