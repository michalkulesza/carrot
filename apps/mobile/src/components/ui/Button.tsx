import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { SymbolView, SFSymbol } from 'expo-symbols'
import { calmTiming, palette, PaletteKey, radius, RadiusKey, space, typography, usePressScale } from '../../theme'
import { lightHaptic } from './haptics'

export type ButtonVariant = 'primary' | 'secondary' | 'surface' | 'destructive' | 'danger' | 'text' | 'onImage' | 'dark' | 'contrast' | 'outline'
export type ButtonSurface = 'default' | 'glass'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl'

interface ButtonProps {
  label: string
  onPress: () => void | Promise<unknown>
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: SFSymbol
  trailingIcon?: SFSymbol
  leading?: ReactNode
  surface?: ButtonSurface
  radiusKey?: RadiusKey
  fullWidth?: boolean
  loading?: boolean
  disabled?: boolean
  accessibilityLabel?: string
}

const HEIGHTS: Record<ButtonSize, number> = { sm: 34, md: 38, lg: 44, xl: 54 }
const MIN_TARGET = 44

const BACKGROUNDS: Record<ButtonVariant, string> = {
  primary: palette.action,
  secondary: palette.control,
  surface: palette.background,
  destructive: palette.errorBg,
  danger: palette.error,
  text: 'transparent',
  onImage: palette.onImage,
  dark: palette.ink,
  contrast: palette.glassInk,
  outline: palette.glassOutlineFill,
}

const FOREGROUNDS: Record<ButtonVariant, string> = {
  primary: palette.onAction,
  secondary: palette.ink,
  surface: palette.ink,
  destructive: palette.error,
  danger: palette.onAction,
  text: palette.actionText,
  onImage: palette.onImageText,
  dark: palette.background,
  contrast: palette.background,
  outline: palette.glassInk,
}

const DISABLED_FOREGROUNDS: Partial<Record<ButtonVariant, PaletteKey>> = {
  secondary: 'placeholder',
  surface: 'placeholder',
  text: 'placeholder',
}

const OUTLINE_BORDER_WIDTH = 1.5

const Button = ({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  trailingIcon,
  leading,
  surface = 'default',
  radiusKey = 'control',
  fullWidth,
  loading,
  disabled,
  accessibilityLabel,
}: ButtonProps) => {
  const pending = useRef(false)
  const { animatedStyle, onPressIn, onPressOut } = usePressScale()

  const height = HEIGHTS[size]
  const inactive = Boolean(disabled || loading)
  const hitSlopInset = Math.max(0, (MIN_TARGET - height) / 2)
  const hitSlop = useMemo(
    () => ({ top: hitSlopInset, bottom: hitSlopInset, left: hitSlopInset, right: hitSlopInset }),
    [hitSlopInset],
  )

  const isGlass = surface === 'glass'
  const disabledForeground = DISABLED_FOREGROUNDS[variant]
  const glassDisabled = Boolean(disabled && isGlass && variant !== 'text')
  const activeBackground = isGlass && variant === 'primary' ? palette.glassAction : BACKGROUNDS[variant]
  const activeForeground = isGlass && variant === 'primary' ? palette.onImage : FOREGROUNDS[variant]
  const disabledBackground = glassDisabled
    ? palette.glassDisabledFill
    : disabled && variant === 'primary'
      ? palette.actionDisabled
      : null
  const foreground = glassDisabled
    ? palette.glassDisabledText
    : disabled && disabledForeground
      ? palette[disabledForeground]
      : activeForeground
  const borderRadius = radius[radiusKey]
  const fadeEnabled = disabledBackground !== null
  const enabledOpacity = useSharedValue(disabled ? 0 : 1)

  useEffect(() => {
    enabledOpacity.value = withTiming(disabled ? 0 : 1, calmTiming)
  }, [disabled, enabledOpacity])

  const enabledLayerStyle = useAnimatedStyle(() => ({ opacity: enabledOpacity.value }))

  const labelTypography = size === 'xl' ? typography.buttonLarge : typography.button
  const horizontalPadding = variant === 'text' ? space.xs : size === 'sm' ? space.md : space.lg

  const handlePress = useCallback(async () => {
    if (pending.current) return
    pending.current = true
    lightHaptic()

    try {
      await onPress()
    } finally {
      pending.current = false
    }
  }, [onPress])

  const containerStyle = useMemo(
    () => [
      styles.container,
      {
        height,
        borderRadius,
        backgroundColor: disabledBackground ?? activeBackground,
        paddingHorizontal: horizontalPadding,
      },
      variant === 'outline' && styles.outline,
      fullWidth && styles.fullWidth,
      animatedStyle,
    ],
    [height, borderRadius, disabledBackground, activeBackground, horizontalPadding, variant, fullWidth, animatedStyle],
  )

  const accessibilityState = useMemo(() => ({ disabled: inactive, busy: loading }), [inactive, loading])

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={inactive}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={accessibilityState}
      style={fullWidth ? styles.fullWidth : undefined}
    >
      <Animated.View style={containerStyle}>
        {fadeEnabled ? (
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { borderRadius, backgroundColor: activeBackground }, enabledLayerStyle]}
          />
        ) : null}
        {loading ? (
          <ActivityIndicator color={foreground} />
        ) : (
          <View style={styles.content}>
            {leading}
            {icon ? <SymbolView name={icon} size={labelTypography.fontSize} tintColor={foreground} /> : null}
            <Text style={[labelTypography, { color: foreground }]} numberOfLines={1}>
              {label}
            </Text>
            {trailingIcon ? (
              <SymbolView name={trailingIcon} size={labelTypography.fontSize} weight="semibold" tintColor={foreground} />
            ) : null}
          </View>
        )}
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: OUTLINE_BORDER_WIDTH, borderColor: palette.glassOutlineBorder },
  fullWidth: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
})

export default Button
