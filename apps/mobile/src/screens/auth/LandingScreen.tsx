import { useCallback, useMemo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, RotatingWord } from '../../components/ui'
import { lightHaptic } from '../../components/ui/haptics'
import { paletteTones, palette, photoTextShadow, screenGutter, space, typography } from '../../theme'
import { writeLandingSeen } from '../../storage/authLanding'

const WORD_STYLE = { ...typography.displayTitle, ...photoTextShadow, color: paletteTones.glassLink[1] }

const LandingScreen = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()

  const words = useMemo(() => t('onboarding.landing.words', { returnObjects: true }) as string[], [t])
  const containerStyle = useMemo(
    () => [styles.container, { paddingBottom: insets.bottom + space.xl }],
    [insets.bottom],
  )

  const handleContinue = useCallback(async () => {
    await writeLandingSeen()
    router.replace('/(auth)/welcome')
  }, [router])

  const handleSignInPress = useCallback(() => {
    lightHaptic()
    void handleContinue()
  }, [handleContinue])

  return (
    <View style={containerStyle}>
      <View style={styles.headline}>
        <Text style={[typography.displayTitle, photoTextShadow, styles.lead]}>{t('onboarding.landing.lead')}</Text>
        <RotatingWord words={words} textStyle={WORD_STYLE} lineHeight={typography.displayTitle.lineHeight} />
      </View>
      <Button
        label={t('onboarding.landing.getStarted')}
        trailingIcon="arrow.right"
        surface="glass"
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
        <Text style={[typography.subtitle, photoTextShadow, styles.lead]}>
          {t('onboarding.landing.haveAccount')}{' '}
          <Text style={styles.signIn}>{t('onboarding.landing.signIn')}</Text>
        </Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: screenGutter, gap: space.lg },
  headline: { marginBottom: space.sm },
  lead: { color: palette.onImage },
  signInRow: { alignSelf: 'center', paddingVertical: space.xs },
  signIn: { fontWeight: '600', textDecorationLine: 'underline' },
})

export default LandingScreen
