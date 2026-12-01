import { useCallback, useMemo, useRef, useState } from 'react'
import { Linking, StyleSheet, Text } from 'react-native'
import { useRouter } from 'expo-router'
import { Trans, useTranslation } from 'react-i18next'
import { AntDesign } from '@expo/vector-icons'
import { AppText, Button } from '../../components/ui'
import { palette, space } from '../../theme'
import { useAuth } from '../../context/AuthContext'
import { useTapGuard } from '../../hooks/useTapGuard'
import { PRIVACY_POLICY_URL } from '../../constants/links'
import AuthStep from './AuthStep'
import InlineError from './InlineError'

const GOOGLE_ICON_SIZE = 18
const GOOGLE_ICON_COLOR = palette.glassInk as unknown as string

const WelcomeScreen = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { loginWithGoogle } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const googlePending = useRef(false)
  const acceptTap = useTapGuard()

  const googleIcon = useMemo(
    () => <AntDesign name="google" size={GOOGLE_ICON_SIZE} color={GOOGLE_ICON_COLOR} />,
    [],
  )

  const handleGoogle = useCallback(async () => {
    if (googlePending.current) return

    googlePending.current = true
    setError(null)

    try {
      const { isNewUser } = await loginWithGoogle()
      if (isNewUser) router.replace('/(auth)/name')
    } catch (e) {
      const cancelled = e instanceof Error && /cancel/i.test(`${e.message} ${(e as { code?: string }).code ?? ''}`)
      if (!cancelled) setError(t('auth.googleSignInError'))
    } finally {
      googlePending.current = false
    }
  }, [loginWithGoogle, router, t])

  const handleOpenPrivacyPolicy = useCallback(() => {
    if (acceptTap()) void Linking.openURL(PRIVACY_POLICY_URL)
  }, [acceptTap])

  const legalComponents = useMemo(
    () => ({
      link: <Text style={styles.legalLink} accessibilityRole="link" onPress={handleOpenPrivacyPolicy} />,
    }),
    [handleOpenPrivacyPolicy],
  )

  const handleEmail = useCallback(() => router.push('/(auth)/email'), [router])

  return (
    <AuthStep>
      <AppText variant="recipeTitle" tone="glassInk" accessibilityRole="header">
        {t('onboarding.welcome.title')}
      </AppText>
      <AppText variant="subtitle" tone="glassTextSecondary" style={styles.subtitle}>
        {t('onboarding.welcome.subtitle')}
      </AppText>
      <Button
        label={t('auth.continueWithGoogle')}
        variant="outline"
        surface="glass"
        size="xl"
        radiusKey="option"
        leading={googleIcon}
        fullWidth
        onPress={handleGoogle}
      />
      <Button
        label={t('onboarding.welcome.email')}
        icon="envelope.fill"
        surface="glass"
        size="xl"
        radiusKey="option"
        fullWidth
        onPress={handleEmail}
      />
      <InlineError message={error} />
      <AppText variant="legal" tone="glassTextTertiary" style={styles.legal}>
        <Trans i18nKey="onboarding.welcome.legal" components={legalComponents} />
      </AppText>
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  subtitle: { marginTop: -space.sm },
  legal: { textAlign: 'center' },
  legalLink: { color: palette.glassLink, textDecorationLine: 'underline' },
})

export default WelcomeScreen
