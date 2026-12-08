import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { Trans, useTranslation } from 'react-i18next'
import { AppText, Button, CodeInput } from '../../../components/ui'
import { successHaptic } from '../../../components/ui/haptics'
import { getRateLimitMessage } from '@carrot/shared/api/errors'
import { useAuth } from '../../../context/AuthContext'
import { palette, space, typography } from '../../../theme'
import AuthStep from '../AuthStep'
import AuthLink from '../AuthLink'
import InlineError from '../InlineError'
import StepHeader from '../StepHeader'
import { authErrorMessage } from '../helpers'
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
        const rateLimit = getRateLimitMessage(e)
        setError(rateLimit ? t(rateLimit.key, rateLimit.params) : t(verifyErrorKey(e instanceof Error ? e.message : '')))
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
      setError(authErrorMessage(e, t, 'onboarding.email.sendError'))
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
    <AuthStep underHeader>
      <StepHeader title={t('onboarding.verify.title')} />
      <View style={styles.sentRow}>
        <Text style={[typography.body, styles.secondary]}>
          <Trans
            i18nKey="onboarding.verify.sentTo"
            values={{ email: signupEmail }}
            components={{ bold: <Text style={styles.bold} /> }}
          />
          {' · '}
        </Text>
        <AuthLink label={t('onboarding.verify.change')} onPress={handleChangeEmail} variant="body" />
      </View>
      <CodeInput
        value={code}
        onChangeText={handleChangeText}
        error={hasError}
        autoFocus
        editable={!verifying}
        accessibilityLabel={t('onboarding.verify.codeLabel')}
      />
      <InlineError message={error} />
      <Button
        label={t('auth.verify')}
        size="xl"
        radiusKey="option"
        disabled={!codeComplete}
        loading={verifying}
        fullWidth
        onPress={handleVerifyPress}
      />
      <View style={styles.resendRow}>
        <AppText variant="subtitle" tone="textSecondary">
          {t('onboarding.verify.didntGetIt')}
        </AppText>
        {seconds > 0 ? (
          <AppText variant="subtitle" tone="textSecondary" tabular>
            {t('onboarding.verify.resendIn', { time: formatCooldown(seconds) })}
          </AppText>
        ) : (
          <AuthLink label={t('auth.resendCode')} onPress={handleResend} />
        )}
      </View>
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  sentRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', marginTop: -space.sm },
  secondary: { color: palette.textSecondary },
  bold: { ...typography.body, fontWeight: '600', color: palette.ink },
  resendRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs, minHeight: 32 },
})

export default VerifyScreen
