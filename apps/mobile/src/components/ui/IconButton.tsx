import { useCallback, useMemo } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native'
import Animated from 'react-native-reanimated'
import { SymbolView, SFSymbol } from 'expo-symbols'
import FrostedSurface from './FrostedSurface'
import { palette, PaletteKey, radius, typography, usePressScale } from '../../theme'
import { lightHaptic } from './haptics'

export type IconButtonVariant = 'primary' | 'control' | 'frosted' | 'glass'
export type IconButtonSize = 40 | 44

interface IconButtonProps {
  icon?: SFSymbol
  label?: string
  onPress?: () => void | Promise<unknown>
  accessibilityLabel: string
  variant?: IconButtonVariant
  size?: IconButtonSize
  disabled?: boolean
  loading?: boolean
  iconTone?: PaletteKey
  selected?: boolean
}

const ICON_SIZE = 18
const PILL_PADDING = 16

const FLAT_BACKGROUNDS = {
  control: palette.control,
  glass: palette.glassControl,
}

const FOREGROUNDS = {
  primary: palette.onAction,
  control: palette.ink,
  frosted: palette.ink,
  glass: palette.glassInk,
}

const IconButton = ({
  icon,
  label,
  onPress,
  accessibilityLabel,
  variant = 'control',
  size = 40,
  disabled,
  loading,
  iconTone,
  selected,
}: IconButtonProps) => {
  const { animatedStyle: pressStyle, onPressIn, onPressOut } = usePressScale()
  const hitSlopInset = (44 - size) / 2

  const handlePress = useCallback(() => {
    lightHaptic()
    onPress?.()
  }, [onPress])

  const hitSlop = useMemo(
    () => ({ top: hitSlopInset, bottom: hitSlopInset, left: hitSlopInset, right: hitSlopInset }),
    [hitSlopInset],
  )

  const foreground = iconTone ? palette[iconTone] : FOREGROUNDS[variant]
  const surfaceTone = variant === 'primary' ? 'action' : 'neutral'
  const flatBackground = variant === 'control' || variant === 'glass' ? FLAT_BACKGROUNDS[variant] : null
  const hasSurface = flatBackground === null
  const isPill = Boolean(label) && !icon
  const isInert = disabled || loading
  const dimmed = disabled && !loading
  const circleStyle = useMemo(
    () => [
      styles.circle,
      isPill ? { minWidth: size, height: size, paddingHorizontal: PILL_PADDING } : { width: size, height: size },
      flatBackground !== null && { backgroundColor: flatBackground },
      dimmed && styles.dimmed,
      pressStyle,
    ],
    [size, isPill, flatBackground, dimmed, pressStyle],
  )

  const circle = (
    <Animated.View style={circleStyle}>
      {hasSurface ? <FrostedSurface tone={surfaceTone} /> : null}
      {loading ? <ActivityIndicator size="small" color={foreground} /> : null}
      {icon && !loading ? <SymbolView name={icon} size={ICON_SIZE} weight="semibold" tintColor={foreground} /> : null}
      {label && !loading ? <Text style={[typography.button, { color: foreground }]}>{label}</Text> : null}
    </Animated.View>
  )

  if (!onPress) {
    return (
      <Animated.View accessible accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
        {circle}
      </Animated.View>
    )
  }

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={isInert}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isInert, busy: loading, selected }}
    >
      {circle}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  dimmed: { opacity: 0.4 },
  circle: { borderRadius: radius.round, alignItems: 'center', justifyContent: 'center' },
})

export default IconButton
