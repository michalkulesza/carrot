import { memo, useCallback } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SymbolView } from 'expo-symbols'
import { palette } from '../../theme'
import {
  MENU_CHECK_SIZE,
  MENU_CHEVRON_SIZE,
  MENU_DISABLED_OPACITY,
  MENU_DOT_RING,
  MENU_DOT_SIZE,
  MENU_ICON_SIZE,
  MENU_LABEL_FONT_SIZE,
  MENU_LABEL_FONT_WEIGHT,
  MENU_LABEL_LINE_HEIGHT,
  MENU_ROW_GAP,
  MENU_ROW_PADDING_H,
  MENU_ROW_PADDING_V,
  MENU_ROW_PADDING_V_COMPACT,
  MENU_SECTION_BAND_HEIGHT,
  MENU_SUBTITLE_FONT_SIZE,
  MENU_VALUE_FONT_SIZE,
} from './constants'
import { menuIcons } from './menuIcons'
import type { ContextMenuItem } from './types'

interface MenuRowProps {
  item: ContextMenuItem
  first: boolean
  compact: boolean
  onPress: (item: ContextMenuItem) => void
}

const MenuRow = ({ item, first, compact, onPress }: MenuRowProps) => {
  const { label, subtitle, icon, iconColor, dotColor, value, checked, destructive, disabled, sectionStart, submenu } = item
  const handlePress = useCallback(() => onPress(item), [onPress, item])
  const rowStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      styles.row,
      compact && styles.compact,
      !first && !sectionStart && styles.separator,
      pressed && styles.pressed,
      disabled && styles.disabled,
    ],
    [first, compact, sectionStart, disabled],
  )
  const color = destructive ? palette.menuDestructive : palette.ink

  return (
    <View>
      {sectionStart && !first ? <View style={styles.band} /> : null}
      <Pressable
        style={rowStyle}
        onPress={handlePress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${label}, ${subtitle}` : label}
        accessibilityState={{ selected: !!checked, disabled: !!disabled }}
      >
        {icon || dotColor ? (
          <View style={styles.leading}>
            {icon ? (
              <SymbolView name={icon} size={MENU_ICON_SIZE} tintColor={iconColor ?? color} />
            ) : (
              <View style={styles.dotRing}>
                <View style={[styles.dot, { backgroundColor: dotColor }]} />
              </View>
            )}
          </View>
        ) : null}
        <View style={styles.text}>
          <Text style={[styles.label, { color }]} numberOfLines={1}>
            {label}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {value ? (
          <Text style={styles.value} numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {checked ? <SymbolView name={menuIcons.check} size={MENU_CHECK_SIZE} tintColor={palette.menuCheck} /> : null}
        {submenu ? (
          <SymbolView name={menuIcons.chevronRight} size={MENU_CHEVRON_SIZE} tintColor={palette.textSecondary} />
        ) : null}
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: MENU_ROW_GAP,
    paddingVertical: MENU_ROW_PADDING_V,
    paddingHorizontal: MENU_ROW_PADDING_H,
  },
  compact: { paddingVertical: MENU_ROW_PADDING_V_COMPACT },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.menuSeparator },
  band: { height: MENU_SECTION_BAND_HEIGHT, backgroundColor: palette.menuSectionBand },
  pressed: { backgroundColor: palette.menuPressed },
  disabled: { opacity: MENU_DISABLED_OPACITY },
  leading: { width: MENU_ICON_SIZE, height: MENU_ICON_SIZE, alignItems: 'center', justifyContent: 'center' },
  dotRing: {
    width: MENU_DOT_SIZE + MENU_DOT_RING * 2,
    height: MENU_DOT_SIZE + MENU_DOT_RING * 2,
    borderRadius: (MENU_DOT_SIZE + MENU_DOT_RING * 2) / 2,
    borderWidth: MENU_DOT_RING,
    borderColor: palette.menuGlassRing,
  },
  dot: { flex: 1, borderRadius: MENU_DOT_SIZE / 2 },
  text: { flex: 1 },
  label: { fontSize: MENU_LABEL_FONT_SIZE, lineHeight: MENU_LABEL_LINE_HEIGHT, fontWeight: MENU_LABEL_FONT_WEIGHT },
  subtitle: { fontSize: MENU_SUBTITLE_FONT_SIZE, color: palette.textSecondary },
  value: { flexShrink: 1, fontSize: MENU_VALUE_FONT_SIZE, color: palette.textSecondary },
})

export default memo(MenuRow)
