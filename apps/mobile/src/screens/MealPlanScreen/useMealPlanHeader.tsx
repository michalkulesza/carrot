import { useLayoutEffect } from 'react'
import { View } from 'react-native'
import type { NativeStackHeaderItemCustom } from '@react-navigation/native-stack'
import { useTranslation } from 'react-i18next'
import type { NavigationProp, NavigationState } from '@react-navigation/native'
import HeaderTitle from '../../components/HeaderTitle'
import ScrollEdgeEffectAnchor from '../../components/ScrollEdgeEffectAnchor'
import { IconButton } from '../../components/ui'
import { styles } from './styles'

const MealPlanHeaderTitle = () => {
  const { t } = useTranslation()

  return (
    <View style={styles.headerTitle}>
      <ScrollEdgeEffectAnchor />
      <HeaderTitle title={t('nav.mealPlan')} />
    </View>
  )
}

const renderMealPlanHeaderTitle = () => <MealPlanHeaderTitle />

export const useMealPlanHeader = ({
  navigation,
  exporting,
  onExportPdf,
}: {
  navigation: Omit<NavigationProp<ReactNavigation.RootParamList>, 'getState'> & {
    getState(): NavigationState | undefined
  }
  exporting: boolean
  onExportPdf: () => void
}) => {
  const { t } = useTranslation()

  useLayoutEffect(() => {
    const exportItem: NativeStackHeaderItemCustom = {
      type: 'custom',
      hidesSharedBackground: true,
      element: (
        <IconButton
          variant="frosted"
          icon="printer"
          loading={exporting}
          accessibilityLabel={t('shoppingList.exportPdf')}
          onPress={onExportPdf}
        />
      ),
    }

    const headerOptions = {
      headerTitle: renderMealPlanHeaderTitle,
      headerRight: undefined,
      unstable_headerRightItems: () => [exportItem],
    }

    navigation.setOptions(headerOptions)
  }, [navigation, exporting, onExportPdf, t])
}
