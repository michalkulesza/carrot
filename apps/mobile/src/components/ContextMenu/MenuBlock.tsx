import { memo, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { BlurView } from 'expo-blur'
import { useResolvedColorScheme } from '../../context/ColorSchemeContext'
import { palette } from '../../theme'
import { MENU_BLUR_INTENSITY, MENU_RADIUS } from './constants'
import MenuRow from './MenuRow'
import type { ContextMenuItem } from './types'

interface MenuBlockProps {
  items: ContextMenuItem[]
  compact: boolean
  onPress: (item: ContextMenuItem) => void
  top?: ReactNode
  bottom?: ReactNode
}

const MenuBlock = ({ items, compact, onPress, top, bottom }: MenuBlockProps) => {
  const colorScheme = useResolvedColorScheme()

  return (
    <View style={styles.shadow}>
      <View style={styles.clip}>
        <BlurView
          style={StyleSheet.absoluteFill}
          intensity={MENU_BLUR_INTENSITY}
          tint={colorScheme === 'dark' ? 'dark' : 'light'}
          blurMethod="dimezisBlurViewSdk31Plus"
        />
        <View style={[StyleSheet.absoluteFill, styles.tint]} pointerEvents="none" />
        {top}
        {items.map((item, index) => (
          <MenuRow key={item.key} item={item} first={index === 0} compact={compact} onPress={onPress} />
        ))}
        {bottom}
        <View style={[StyleSheet.absoluteFill, styles.ring]} pointerEvents="none" />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  shadow: {
    borderRadius: MENU_RADIUS,
    shadowColor: palette.menuShadow,
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 1,
    shadowRadius: 24,
  },
  clip: { borderRadius: MENU_RADIUS, overflow: 'hidden' },
  tint: { backgroundColor: palette.menuGlassTint },
  ring: { borderRadius: MENU_RADIUS, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.menuGlassRing },
})

export default memo(MenuBlock)
