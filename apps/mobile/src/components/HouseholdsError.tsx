import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useHousehold } from '../context/HouseholdContext'
import { palette, space } from '../theme'
import { AppText, Button } from './ui'

const HouseholdsError = () => {
  const { t } = useTranslation()
  const { retryHouseholds } = useHousehold()

  return (
    <View style={styles.container} accessibilityRole="alert">
      <AppText variant="body" tone="error" style={styles.message}>
        {t('households.loadFailed')}
      </AppText>
      <Button variant="secondary" size="lg" label={t('common.tryAgain')} onPress={retryHouseholds} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    padding: space.xl,
    backgroundColor: palette.background,
  },
  message: { textAlign: 'center' },
})

export default HouseholdsError
