import { memo, useCallback } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import { SymbolView } from 'expo-symbols'
import { palette } from '../../theme'
import {
  MENU_DISABLED_OPACITY,
  MENU_ICON_SIZE,
  MENU_LABEL_FONT_SIZE,
  MENU_LABEL_FONT_WEIGHT,
  MENU_LABEL_LINE_HEIGHT,
  MENU_ROW_GAP,
  MENU_ROW_PADDING_H,
  MENU_ROW_PADDING_V,
} from './constants'
import type { ContextMenuItem } from './types'

interface MenuRowProps {
  item: ContextMenuItem
  first: boolean
  onSelect: (item: ContextMenuItem) => void
}

const MenuRow = ({ item, first, onSelect }: MenuRowProps) => {
  const { label, icon, destructive, disabled } = item
  const handlePress = useCallback(() => onSelect(item), [onSelect, item])
  const rowStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      styles.row,
      !first && styles.separator,
      pressed && styles.pressed,
      disabled && styles.disabled,
    ],
    [first, disabled],
  )
  const color = destructive ? palette.menuDestructive : palette.ink

  return (
    <Pressable
      style={rowStyle}
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {label}
      </Text>
      {icon ? <SymbolView name={icon} size={MENU_ICON_SIZE} tintColor={color} /> : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: MENU_ROW_GAP,
    paddingVertical: MENU_ROW_PADDING_V,
    paddingHorizontal: MENU_ROW_PADDING_H,
  },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.menuSeparator },
  pressed: { backgroundColor: palette.menuPressed },
  disabled: { opacity: MENU_DISABLED_OPACITY },
  label: { flexShrink: 1, fontSize: MENU_LABEL_FONT_SIZE, lineHeight: MENU_LABEL_LINE_HEIGHT, fontWeight: MENU_LABEL_FONT_WEIGHT },
})

export default memo(MenuRow)
