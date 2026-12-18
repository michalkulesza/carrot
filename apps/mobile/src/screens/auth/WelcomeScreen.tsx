import { useCallback, useMemo, useRef, useState } from 'react'
import { Linking, StyleSheet, Text } from 'react-native'
import { useRouter } from 'expo-router'
import { Trans, useTranslation } from 'react-i18next'
import { AppText, BrandMark, Button } from '../../components/ui'
import { palette } from '../../theme'
import { useAuth } from '../../context/AuthContext'
import { useTapGuard } from '../../hooks/useTapGuard'
import { PRIVACY_POLICY_URL } from '../../constants/links'
import AppleSignInButton from './AppleSignInButton'
import AuthStep from './AuthStep'
import GoogleSignInButton from './GoogleSignInButton'
import InlineError from './InlineError'
import OrDivider from './OrDivider'
import StepHeader from './StepHeader'
import { useGoogleSignIn } from './useGoogleSignIn'

const WelcomeScreen = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { loginWithApple } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const applePending = useRef(false)
  const acceptTap = useTapGuard()

  const handleGoogle = useGoogleSignIn(setError)

  const handleApple = useCallback(async () => {
    if (applePending.current) return

    applePending.current = true
    setError(null)

    try {
      const result = await loginWithApple()
      if (result.status === 'account_choice') router.push('/(auth)/apple-choice')
      else if (result.isNewUser) router.replace('/(auth)/name')
    } catch (e) {
      const code = (e as { code?: string }).code
      const message = e instanceof Error ? e.message : ''
      if (code === 'ERR_REQUEST_CANCELED') return

      setError(message === 'APPLE_EMAIL_MISSING' ? t('auth.appleEmailMissing') : t('auth.appleSignInError'))
    } finally {
      applePending.current = false
    }
  }, [loginWithApple, router, t])

  const handleOpenPrivacyPolicy = useCallback(() => {
    if (acceptTap()) void Linking.openURL(PRIVACY_POLICY_URL)
  }, [acceptTap])

  const legalComponents = useMemo(
    () => ({
      policy: <Text style={styles.legalLink} accessibilityRole="link" onPress={handleOpenPrivacyPolicy} />,
    }),
    [handleOpenPrivacyPolicy],
  )

  const handleEmail = useCallback(() => router.push('/(auth)/email'), [router])

  const footer = (
    <AppText variant="legal" tone="textTertiary" style={styles.legal}>
      <Trans i18nKey="onboarding.welcome.legal" components={legalComponents} />
    </AppText>
  )

  return (
    <AuthStep footer={footer} centered>
      <BrandMark />
      <StepHeader title={t('onboarding.welcome.title')} subtitle={t('onboarding.welcome.subtitle')} />
      <Button
        label={t('onboarding.welcome.email')}
        size="xl"
        radiusKey="option"
        fullWidth
        onPress={handleEmail}
      />
      <OrDivider />
      <AppleSignInButton onPress={handleApple} />
      <GoogleSignInButton onPress={handleGoogle} />
      <InlineError message={error} />
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  legal: { textAlign: 'center' },
  legalLink: { color: palette.actionText, fontWeight: '600', textDecorationLine: 'underline' },
})

export default WelcomeScreen
