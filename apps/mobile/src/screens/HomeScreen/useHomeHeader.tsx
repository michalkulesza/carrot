import { useCallback, useLayoutEffect, useRef } from 'react'
import { View } from 'react-native'
import type { NativeStackHeaderItemCustom } from '@react-navigation/native-stack'
import { useNavigation } from 'expo-router'
import { useTranslation } from 'react-i18next'
import HouseholdHeaderTitle from '../../components/HouseholdHeaderTitle'
import { useHousehold } from '../../context/HouseholdContext'
import { useHouseholdMenu } from '../../hooks/useHouseholdMenu'
import type { ContextMenuAnchor } from '../../components/ContextMenu'
import { IconButton } from '../../components/ui'

interface UseHomeHeaderParams {
  isFetching: boolean
  onAddPress: (anchor: ContextMenuAnchor) => void
}

export const useHomeHeader = ({ isFetching, onAddPress }: UseHomeHeaderParams) => {
  const navigation = useNavigation()
  const { t } = useTranslation()
  const { isLoadingHouseholds, activeHousehold } = useHousehold()
  const { openHouseholdMenu, switchingHousehold } = useHouseholdMenu(isFetching)
  const addButtonRef = useRef<View>(null)

  const homeTitle = t('nav.home')
  const addLabel = t('addMenu.label')

  const handleAddPress = useCallback(() => {
    addButtonRef.current?.measureInWindow((x, y, width, height) => onAddPress({ x, y, width, height }))
  }, [onAddPress])

  const renderHeaderTitle = useCallback(
    () => (
      <HouseholdHeaderTitle
        prominent
        title={homeTitle}
        onOpenHouseholdMenu={openHouseholdMenu}
        activeHousehold={activeHousehold}
        isLoadingHouseholds={isLoadingHouseholds}
      />
    ),
    [
      activeHousehold,
      homeTitle,
      isLoadingHouseholds,
      openHouseholdMenu,
    ],
  )

  useLayoutEffect(() => {
    const addItem: NativeStackHeaderItemCustom = {
      type: 'custom',
      hidesSharedBackground: true,
      element: (
        <View ref={addButtonRef} collapsable={false}>
          <IconButton variant="primary" icon="plus" accessibilityLabel={addLabel} onPress={handleAddPress} />
        </View>
      ),
    }

    const headerOptions = {
      title: homeTitle,
      headerTitle: renderHeaderTitle,
      unstable_headerRightItems: () => [addItem],
    }

    navigation.setOptions(headerOptions)
  }, [addLabel, handleAddPress, homeTitle, navigation, renderHeaderTitle])

  return { switchingHousehold }
}
