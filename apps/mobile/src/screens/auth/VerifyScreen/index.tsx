import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { Trans, useTranslation } from 'react-i18next'
import { AppText, Button, CodeInput } from '../../../components/ui'
import { successHaptic } from '../../../components/ui/haptics'
import { useAuth } from '../../../context/AuthContext'
import { palette, space, typography } from '../../../theme'
import AuthStep from '../AuthStep'
import GlassLink from '../GlassLink'
import InlineError from '../InlineError'
import StepHeader from '../StepHeader'
import { CODE_LENGTH, ERROR_SHAKE_CLEAR_MS, formatCooldown, verifyErrorKey } from './helpers'
import { useResendCooldown } from './useResendCooldown'

const VerifyScreen = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { signupEmail, verifyEmailCode, requestEmailCode, clearPendingSignup } = useAuth()
  const { seconds, start: startCooldown } = useResendCooldown()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const verifyPending = useRef(false)
  const resendPending = useRef(false)
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (clearTimer.current) clearTimeout(clearTimer.current)
  }, [])

  const handleBack = useCallback(() => router.back(), [router])

  const handleChangeText = useCallback((value: string) => {
    setCode(value)
    setError(null)
  }, [])

  const handleVerify = useCallback(
    async (value: string) => {
      if (verifyPending.current || !signupEmail || value.length !== CODE_LENGTH) return

      verifyPending.current = true
      setVerifying(true)
      setError(null)

      try {
        const result = await verifyEmailCode(signupEmail, value)
        successHaptic()
        if (result === 'signup_required') router.replace('/(auth)/name')
      } catch (e) {
        setError(t(verifyErrorKey(e instanceof Error ? e.message : '')))
        clearTimer.current = setTimeout(() => setCode(''), ERROR_SHAKE_CLEAR_MS)
      } finally {
        verifyPending.current = false
        setVerifying(false)
      }
    },
    [signupEmail, verifyEmailCode, router, t],
  )

  useEffect(() => {
    if (code.length === CODE_LENGTH) void handleVerify(code)
  }, [code, handleVerify])

  const handleVerifyPress = useCallback(() => handleVerify(code), [handleVerify, code])

  const handleResend = useCallback(async () => {
    if (resendPending.current || seconds > 0 || !signupEmail) return

    resendPending.current = true
    setError(null)

    try {
      await requestEmailCode(signupEmail, { resend: true })
      startCooldown()
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('onboarding.email.sendError'))
    } finally {
      resendPending.current = false
    }
  }, [seconds, signupEmail, requestEmailCode, startCooldown, t])

  const handleChangeEmail = useCallback(async () => {
    await clearPendingSignup()

    if (router.canGoBack()) router.back()
    else router.replace('/(auth)/email')
  }, [clearPendingSignup, router])

  if (!signupEmail) return <Redirect href="/(auth)/email" />

  const codeComplete = code.length === CODE_LENGTH
  const hasError = error !== null

  return (
    <AuthStep>
      <StepHeader title={t('onboarding.verify.title')} onBack={handleBack} />
      <View style={styles.sentRow}>
        <Text style={[typography.subtitle, styles.secondary]}>
          <Trans
            i18nKey="onboarding.verify.sentTo"
            values={{ email: signupEmail }}
            components={{ bold: <Text style={styles.bold} /> }}
          />
          {' · '}
        </Text>
        <GlassLink label={t('onboarding.verify.change')} onPress={handleChangeEmail} variant="subtitle" />
      </View>
      <CodeInput
        value={code}
        onChangeText={handleChangeText}
        error={hasError}
        variant="glass"
        autoFocus
        editable={!verifying}
        accessibilityLabel={t('onboarding.verify.codeLabel')}
      />
      <InlineError message={error} />
      <Button
        label={t('auth.verify')}
        surface="glass"
        size="xl"
        radiusKey="option"
        disabled={!codeComplete}
        loading={verifying}
        fullWidth
        onPress={handleVerifyPress}
      />
      <View style={styles.resendRow}>
        {seconds > 0 ? (
          <AppText variant="meta" tone="glassTextTertiary">
            {t('onboarding.verify.resendIn', { time: formatCooldown(seconds) })}
          </AppText>
        ) : (
          <>
            <AppText variant="meta" tone="glassTextSecondary">
              {t('onboarding.verify.didntGetIt')}
            </AppText>
            <GlassLink label={t('onboarding.verify.resend')} onPress={handleResend} />
          </>
        )}
      </View>
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  sentRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  secondary: { color: palette.glassTextSecondary },
  bold: { ...typography.subtitle, fontWeight: '700', color: palette.glassInk },
  resendRow: { flexDirection: 'row', justifyContent: 'center', gap: space.xs, minHeight: 19 },
})

export default VerifyScreen
