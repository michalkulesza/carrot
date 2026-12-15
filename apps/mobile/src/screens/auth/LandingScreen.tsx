import { useCallback, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { BrandMark, Button, RotatingWord } from '../../components/ui'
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

  const footer = (
    <Button
      label={t('onboarding.landing.getStarted')}
      trailingIcon="arrow.right"
      size="xl"
      radiusKey="option"
      fullWidth
      onPress={handleContinue}
    />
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
})

export default LandingScreen
