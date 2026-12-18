import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Redirect } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useHousehold } from '../../src/context/HouseholdContext'
import HouseholdsError from '../../src/components/HouseholdsError'
import GettingStartedScreen from '../../src/screens/GettingStartedScreen'

export default function Index() {
  const { t } = useTranslation()
  const { hasNoHouseholds, isHouseholdsUnavailable, isLoadingHouseholds } = useHousehold()

  if (isLoadingHouseholds) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" accessibilityLabel={t('common.loading')} />
      </View>
    )
  }
  if (isHouseholdsUnavailable) return <HouseholdsError />
  if (hasNoHouseholds) return <GettingStartedScreen />

  return <Redirect href="/(tabs)/home" />
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
