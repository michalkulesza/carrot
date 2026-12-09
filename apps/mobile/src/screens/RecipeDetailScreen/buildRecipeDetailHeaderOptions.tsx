import type { NativeStackHeaderItemCustom } from '@react-navigation/native-stack'
import { Platform } from 'react-native'
import type { HeaderStore } from './headerStore'
import {
  CalendarHeaderItem,
  CancelHeaderItem,
  CancelTextButton,
  ConnectedEditHeaderTitle,
  EditHeaderItem,
  SaveHeaderItem,
  SaveTextButton,
  ShareHeaderItem,
} from './HeaderItems'

const customItem = (element: NativeStackHeaderItemCustom['element']): NativeStackHeaderItemCustom => ({
  type: 'custom',
  hidesSharedBackground: true,
  element,
})

// Both builders are called once per store (see useRecipeDetailHeader); the returned options never change afterwards.
export const buildViewHeaderOptions = (store: HeaderStore) => {
  const items = [
    customItem(<CalendarHeaderItem store={store} />),
    customItem(<ShareHeaderItem store={store} />),
    customItem(<EditHeaderItem store={store} />),
  ]

  return {
    gestureEnabled: true,
    headerTransparent: true,
    headerTitle: '',
    headerShadowVisible: false,
    headerLeft: undefined,
    unstable_headerLeftItems: undefined,
    headerRight: undefined,
    unstable_headerRightItems: () => items,
  }
}

export const buildEditModeHeaderOptions = (store: HeaderStore) => {
  const isIos = Platform.OS === 'ios'
  const leftItems = [customItem(<CancelHeaderItem store={store} />)]
  const rightItems = [customItem(<SaveHeaderItem store={store} />)]
  const androidLeft = <CancelTextButton store={store} />
  const androidRight = <SaveTextButton store={store} />
  const title = <ConnectedEditHeaderTitle store={store} />

  return {
    gestureEnabled: false,
    headerTransparent: true,
    headerShadowVisible: false,
    headerLeft: isIos ? undefined : () => androidLeft,
    headerRight: isIos ? undefined : () => androidRight,
    headerTitle: () => title,
    unstable_headerLeftItems: () => leftItems,
    unstable_headerRightItems: () => rightItems,
  }
}
