import { useCallback, useLayoutEffect } from 'react'
import type { NativeStackHeaderItemCustom } from '@react-navigation/native-stack'
import { useNavigation } from 'expo-router'
import { useTranslation } from 'react-i18next'
import EdgeEffectHeaderTitle from '../../components/EdgeEffectHeaderTitle'
import type { BrowseView } from '../../storage/browseView'
import ViewToggleButton from './ViewToggleButton'

interface UseBrowseHeaderParams {
  view: BrowseView
  onToggleView: () => void
  onSearchChangeText: (event: { nativeEvent: { text: string } }) => void
  onSearchCancel: () => void
}

export const useBrowseHeader = ({
  view,
  onToggleView,
  onSearchChangeText,
  onSearchCancel,
}: UseBrowseHeaderParams) => {
  const navigation = useNavigation()
  const { t } = useTranslation()
  const browseTitle = t('nav.browse')
  const viewToggleLabel = t(view === 'list' ? 'browse.viewGrid' : 'browse.viewList')
  const searchPlaceholder = t('recipes.searchPlaceholder')

  const renderHeaderTitle = useCallback(() => <EdgeEffectHeaderTitle title={browseTitle} />, [browseTitle])

  useLayoutEffect(() => {
    const viewToggleItem: NativeStackHeaderItemCustom = {
      type: 'custom',
      hidesSharedBackground: true,
      element: <ViewToggleButton view={view} onPress={onToggleView} accessibilityLabel={viewToggleLabel} />,
    }

    const headerOptions = {
      title: browseTitle,
      headerTitle: renderHeaderTitle,
      unstable_headerRightItems: () => [viewToggleItem],
      headerSearchBarOptions: {
        placeholder: searchPlaceholder,
        onChangeText: onSearchChangeText,
        onCancelButtonPress: onSearchCancel,
        hideWhenScrolling: false,
        placement: 'stacked' as const,
        autoCapitalize: 'none' as const,
      },
    }

    navigation.setOptions(headerOptions)
  }, [
    browseTitle,
    navigation,
    onSearchCancel,
    onSearchChangeText,
    renderHeaderTitle,
    searchPlaceholder,
    view,
    viewToggleLabel,
    onToggleView,
  ])
}
