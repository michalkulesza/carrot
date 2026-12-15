import type { TFunction } from 'i18next'
import type { NativeStackHeaderItemCustom } from '@react-navigation/native-stack'
import { Platform } from 'react-native'
import { IconButton } from '../../components/ui'
import { EditHeaderTitle } from './EditHeader'
import HeaderTextButton from './HeaderTextButton'

export const buildEditHeaderOptions = ({
  t,
  dirty,
  saveDisabled,
  transitioning = false,
  onCancel,
  onSave,
}: {
  t: TFunction
  dirty: boolean
  saveDisabled: boolean
  transitioning?: boolean
  onCancel: () => void
  onSave: () => void
}) => {
  const cancelItem: NativeStackHeaderItemCustom = {
    type: 'custom',
    hidesSharedBackground: true,
    element: <IconButton variant="frosted" label={t('common.cancel')} accessibilityLabel={t('common.cancel')} disabled={transitioning} onPress={onCancel} />,
  }
  const saveItem: NativeStackHeaderItemCustom = {
    type: 'custom',
    hidesSharedBackground: true,
    element: (
      <IconButton
        variant="primary"
        label={t('common.save')}
        disabled={saveDisabled || transitioning}
        accessibilityLabel={t('common.save')}
        onPress={onSave}
      />
    ),
  }

  const isIos = Platform.OS === 'ios'
  const renderCancel = () => <HeaderTextButton label={t('common.cancel')} onPress={onCancel} disabled={transitioning} />
  const renderSave = () => <HeaderTextButton label={t('common.save')} onPress={onSave} disabled={saveDisabled || transitioning} accent />

  return {
    gestureEnabled: false,
    headerTransparent: true,
    headerShadowVisible: false,
    headerLeft: isIos ? undefined : renderCancel,
    headerRight: isIos ? undefined : renderSave,
    headerTitle: () => <EditHeaderTitle dirty={dirty} />,
    unstable_headerLeftItems: () => [cancelItem],
    unstable_headerRightItems: () => [saveItem],
  }
}
