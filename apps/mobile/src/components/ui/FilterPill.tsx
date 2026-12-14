import { memo, useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import {
  Pressable,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  StyleSheet,
  Text,
  View,
  type NativeSyntheticEvent,
  type TextLayoutEventData,
} from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type EntryOrExitLayoutType,
} from 'react-native-reanimated'
import { SymbolView, SFSymbol } from 'expo-symbols'
import { useResolvedColorScheme } from '../../context/ColorSchemeContext'
import { palette, paletteTones, typography, useMotion, usePressScale } from '../../theme'
import { lightHaptic } from './haptics'

export type FilterPillTrailing = 'chevron' | 'none'
export type FilterPillVariant = 'filter' | 'dish'

interface FilterPillProps {
  label?: string
  fallbackLabel?: string
  icon?: SFSymbol
  iconSize?: number
  leading?: ReactElement
  active: boolean
  variant?: FilterPillVariant
  trailing?: FilterPillTrailing
  onPress?: () => void
  onLongPress?: () => void
  accessibilityLabel: string
  accessibilityActions?: AccessibilityActionInfo[]
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void
  entering?: EntryOrExitLayoutType
  exiting?: EntryOrExitLayoutType
}

type ToneName = keyof typeof paletteTones

interface VariantStyle {
  borderWidth: number
  restingBorder: ToneName
  restingFill: ToneName
  activeBorder: ToneName
  activeFill: ToneName
  restingText: ToneName
  activeText: ToneName
}

const VARIANTS: Record<FilterPillVariant, VariantStyle> = {
  filter: {
    borderWidth: 1,
    restingBorder: 'dividerStrong',
    restingFill: 'background',
    activeBorder: 'ink',
    activeFill: 'ink',
    restingText: 'ink',
    activeText: 'background',
  },
  dish: {
    borderWidth: 1.5,
    restingBorder: 'dividerCard',
    restingFill: 'background',
    activeBorder: 'action',
    activeFill: 'tint',
    restingText: 'ink',
    activeText: 'ink',
  },
}

const HEIGHT = 36
const GLYPH_SIZE = 14
const CHEVRON_SIZE = 10
const LABEL_GAP = 6
const LABEL_PADDING = 12
const LEADING_PADDING = 4
const TOGGLE_DURATION = 180
const LABEL_MAX_WIDTH = 160
const HIT_SLOP = { top: 4, bottom: 4 }

const FilterPill = ({
  label,
  fallbackLabel,
  icon,
  iconSize = GLYPH_SIZE,
  leading,
  active,
  variant = 'filter',
  trailing = 'none',
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityActions,
  onAccessibilityAction,
  entering,
  exiting,
}: FilterPillProps) => {
  const motion = useMotion()
  const scheme = useResolvedColorScheme()
  const progress = useSharedValue(active ? 1 : 0)
  const [labelOverflows, setLabelOverflows] = useState(false)

  const spec = VARIANTS[variant]
  const toneIndex = scheme === 'dark' ? 1 : 0
  const restingBorder = paletteTones[spec.restingBorder][toneIndex]
  const activeBorder = paletteTones[spec.activeBorder][toneIndex]
  const restingFill = paletteTones[spec.restingFill][toneIndex]
  const activeFill = paletteTones[spec.activeFill][toneIndex]
  const restingText = paletteTones[spec.restingText][toneIndex]
  const activeText = paletteTones[spec.activeText][toneIndex]
  const foreground = palette[active ? spec.activeText : spec.restingText]
  const displayLabel = labelOverflows && fallbackLabel ? fallbackLabel : label
  const innerHeight = HEIGHT - spec.borderWidth * 2

  useEffect(() => {
    progress.value = withTiming(active ? 1 : 0, { duration: motion.layout ? TOGGLE_DURATION : 0 })
  }, [active, motion.layout, progress])

  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1], [restingText, activeText]),
  }))
  const surfaceStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(progress.value, [0, 1], [restingBorder, activeBorder]),
    backgroundColor: interpolateColor(progress.value, [0, 1], [restingFill, activeFill]),
  }))

  const { animatedStyle: pressStyle, onPressIn, onPressOut } = usePressScale()

  const handlePress = useCallback(() => {
    lightHaptic()
    onPress?.()
  }, [onPress])

  const handleProbeLayout = useCallback(
    (event: NativeSyntheticEvent<TextLayoutEventData>) => setLabelOverflows(event.nativeEvent.lines.length > 1),
    [],
  )

  const containerStyle = useMemo(
    () => [styles.container, { borderWidth: spec.borderWidth }, surfaceStyle, pressStyle],
    [spec.borderWidth, surfaceStyle, pressStyle],
  )
  const segmentStyle = useMemo(
    () => [
      styles.segment,
      { height: innerHeight },
      leading ? styles.leadingSegment : styles.labelSegment,
    ],
    [innerHeight, leading],
  )
  const labelTextStyle = useMemo(() => [typography.chip, textStyle, styles.label], [textStyle])

  return (
    <Animated.View layout={motion.layout} entering={entering} exiting={exiting} style={containerStyle}>
      <Pressable
        onPress={handlePress}
        onLongPress={onLongPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        hitSlop={HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected: active }}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
      >
        <View style={segmentStyle}>
          {leading}
          {icon ? <SymbolView name={icon} size={iconSize} weight="semibold" tintColor={foreground} /> : null}
          {displayLabel ? (
            <Animated.Text style={labelTextStyle} numberOfLines={1}>
              {displayLabel}
            </Animated.Text>
          ) : null}
          {trailing === 'chevron' ? (
            <SymbolView name="chevron.down" size={CHEVRON_SIZE} weight="bold" tintColor={foreground} />
          ) : null}
          {fallbackLabel && label ? (
            <Text
              style={styles.probe}
              onTextLayout={handleProbeLayout}
              pointerEvents="none"
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              {label}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: { height: HEIGHT, borderRadius: HEIGHT / 2 },
  segment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: LABEL_GAP },
  labelSegment: { paddingHorizontal: LABEL_PADDING },
  leadingSegment: { paddingLeft: LEADING_PADDING, paddingRight: LABEL_PADDING },
  label: { maxWidth: LABEL_MAX_WIDTH },
  probe: { ...typography.chip, position: 'absolute', width: LABEL_MAX_WIDTH, opacity: 0 },
})

export default memo(FilterPill)
