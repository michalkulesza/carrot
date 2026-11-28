import { memo, useCallback } from 'react'
import { StyleSheet, View } from 'react-native'
import { MenuView } from '@react-native-menu/menu'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { DISH_TYPE_SF_SYMBOLS, taxonomyLabel, type DishType } from '@carrot/shared/taxonomy'
import ThumbnailImage from '../ThumbnailImage'
import FilterPill from '../ui/FilterPill'
import { palette } from '../../theme'
import { DISH_SLIM_THUMB } from './dishTypeMetrics'
import { useDishTypeThumbnailMenu } from './useDishTypeThumbnailMenu'

interface DishTypeSlimPillProps {
  dishType: DishType
  imageUrl: string | null
  selected: boolean
  onPress: (dishType: DishType) => void
  onChangeThumbnail: (dishType: DishType) => void
}

const THUMB_STYLE = { width: DISH_SLIM_THUMB, height: DISH_SLIM_THUMB }
const FALLBACK_SYMBOL_SIZE = 14

const DishTypeSlimPill = ({
  dishType,
  imageUrl,
  selected,
  onPress,
  onChangeThumbnail,
}: DishTypeSlimPillProps) => {
  const { t } = useTranslation()
  const { actions, accessibilityActions, handlePressAction, handleAccessibilityAction, handleOpenMenu } =
    useDishTypeThumbnailMenu({ dishType, onChangeThumbnail })

  const label = taxonomyLabel(t, 'dishType', dishType)
  const symbol = DISH_TYPE_SF_SYMBOLS[dishType] as SFSymbol

  const handlePress = useCallback(() => onPress(dishType), [onPress, dishType])

  const thumbnail = (
    <View style={styles.thumb}>
      {imageUrl ? (
        <ThumbnailImage url={imageUrl} size="small" style={THUMB_STYLE} />
      ) : (
        <SymbolView name={symbol} size={FALLBACK_SYMBOL_SIZE} weight="semibold" tintColor={palette.actionText} />
      )}
    </View>
  )

  return (
    <MenuView
      actions={actions}
      shouldOpenOnLongPress
      onOpenMenu={handleOpenMenu}
      onPressAction={handlePressAction}
    >
      <FilterPill
        leading={thumbnail}
        label={label}
        active={selected}
        onPress={handlePress}
        accessibilityLabel={label}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={handleAccessibilityAction}
      />
    </MenuView>
  )
}

const styles = StyleSheet.create({
  thumb: {
    width: DISH_SLIM_THUMB,
    height: DISH_SLIM_THUMB,
    borderRadius: DISH_SLIM_THUMB / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.tint,
  },
})

export default memo(DishTypeSlimPill)
