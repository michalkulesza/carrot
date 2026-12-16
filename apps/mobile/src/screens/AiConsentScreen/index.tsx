import { useCallback } from 'react'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { Trans, useTranslation } from 'react-i18next'
import { AppText, Button } from '../../components/ui'
import { PRIVACY_POLICY_URL } from '../../constants/links'
import { useTapGuard } from '../../hooks/useTapGuard'
import { palette, space, typography } from '../../theme'
import AuthLink from '../auth/AuthLink'
import AuthStep from '../auth/AuthStep'
import InlineError from '../auth/InlineError'
import StepHeader from '../auth/StepHeader'
import { useAiConsentChoice, type AiConsentVariant } from './useAiConsentChoice'

const MAX_CONTENT_WIDTH = 520

const AiConsentScreen = ({ variant }: { variant: AiConsentVariant }) => {
  const { t } = useTranslation()
  const acceptTap = useTapGuard()
  const { pendingChoice, error, handleAgree, handleNotNow } = useAiConsentChoice(variant)
  const isSaving = pendingChoice !== null

  const handleOpenPrivacyPolicy = useCallback(() => {
    if (acceptTap()) void Linking.openURL(PRIVACY_POLICY_URL)
  }, [acceptTap])

  const footer = (
    <View style={styles.column}>
      <Button
        label={t('aiConsent.agree')}
        size="xl"
        radiusKey="option"
        fullWidth
        disabled={isSaving && pendingChoice !== 'agree'}
        loading={pendingChoice === 'agree'}
        onPress={handleAgree}
      />
      <Button
        label={t('aiConsent.notNow')}
        variant="secondary"
        size="xl"
        radiusKey="option"
        fullWidth
        disabled={isSaving && pendingChoice !== 'decline'}
        loading={pendingChoice === 'decline'}
        onPress={handleNotNow}
      />
      <InlineError message={error} />
    </View>
  )

  return (
    <AuthStep footer={footer} centered>
      <View style={styles.column}>
        <StepHeader title={t('aiConsent.title')} />
        <Text style={[typography.body, styles.message]}>
          <Trans i18nKey="aiConsent.message" components={BOLD_COMPONENTS} />
        </Text>
        <AppText variant="body" tone="textSecondary">
          {t('aiConsent.identity')}
        </AppText>
        <AppText variant="meta" tone="textTertiary">
          {t('aiConsent.declineHint')}
        </AppText>
        <View style={styles.link}>
          <AuthLink label={t('settings.privacyPolicy')} onPress={handleOpenPrivacyPolicy} />
        </View>
      </View>
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', gap: space.lg },
  message: { color: palette.ink },
  link: { alignItems: 'flex-start' },
  bold: { fontWeight: '700', color: palette.ink },
})

const BOLD_COMPONENTS = { bold: <Text style={styles.bold} /> }

export default AiConsentScreen
