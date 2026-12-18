import { ActivityIndicator, View } from 'react-native'
import { Stack } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useAllergenLists } from '@carrot/shared/hooks/useAllergenLists'
import { useAuth } from '../../context/AuthContext'
import { useHousehold } from '../../context/HouseholdContext'
import { useEdgeEffectHeader } from '../../hooks/useEdgeEffectHeader'
import AllergenEditor from './AllergenEditor'
import { styles } from './styles'

const AllergiesScreen = () => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { activeHousehold, isLoadingHouseholds } = useHousehold()
  const lists = useAllergenLists({ activeHousehold, isLoadingHouseholds, userId: user?.id })
  const headerOptions = useEdgeEffectHeader(t('settings.allergiesTitle'))

  if (lists.isLoading) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={headerOptions} />
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      </View>
    )
  }

  return <AllergenEditor personal={lists.personal} household={lists.household} />
}

export default AllergiesScreen
