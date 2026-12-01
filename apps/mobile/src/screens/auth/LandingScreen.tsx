import { useCallback, useMemo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { BrandMark, Button, RotatingWord } from '../../components/ui'
import { lightHaptic } from '../../components/ui/haptics'
import { palette, space, typography } from '../../theme'
import { writeLandingSeen } from '../../storage/authLanding'
import AuthStep from './AuthStep'

const WORD_STYLE = { ...typography.displayTitle, color: palette.action }

const LandingScreen = () => {
  const { t } = useTranslation()
  const router = useRouter()

  const words = useMemo(() => t('onboarding.landing.words', { returnObjects: true }) as string[], [t])

  const handleContinue = useCallback(async () => {
    await writeLandingSeen()
    router.replace('/(auth)/welcome')
  }, [router])

  const handleSignInPress = useCallback(() => {
    lightHaptic()
    void handleContinue()
  }, [handleContinue])

  const footer = (
    <>
      <Button
        label={t('onboarding.landing.getStarted')}
        trailingIcon="arrow.right"
        size="xl"
        radiusKey="option"
        fullWidth
        onPress={handleContinue}
      />
      <Pressable
        onPress={handleSignInPress}
        hitSlop={space.md}
        accessibilityRole="button"
        accessibilityLabel={`${t('onboarding.landing.haveAccount')} ${t('onboarding.landing.signIn')}`}
        style={styles.signInRow}
      >
        <Text style={[typography.button, styles.secondary]}>
          {t('onboarding.landing.haveAccount')} <Text style={styles.signIn}>{t('onboarding.landing.signIn')}</Text>
        </Text>
      </Pressable>
    </>
  )

  return (
    <AuthStep footer={footer} centered>
      <BrandMark />
      <View style={styles.headline}>
        <Text style={[typography.displayTitle, styles.lead]}>{t('onboarding.landing.lead')}</Text>
        <RotatingWord words={words} textStyle={WORD_STYLE} lineHeight={typography.displayTitle.lineHeight} />
      </View>
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  headline: { marginTop: space.xxl },
  lead: { color: palette.ink },
  signInRow: { alignSelf: 'center', paddingVertical: space.xs },
  secondary: { color: palette.textSecondary, fontWeight: '400' },
  signIn: { color: palette.actionText, fontWeight: '600' },
})

export default LandingScreen
