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
import FrostedSurface from './FrostedSurface'
import { useResolvedColorScheme } from '../../context/ColorSchemeContext'
import { palette, paletteTones, typography, useMotion } from '../../theme'
import { lightHaptic } from './haptics'

export type FilterPillTrailing = 'chevron' | 'clear' | 'none'
export type FilterPillVariant = 'glass' | 'solid'

interface FilterPillProps {
  label?: string
  fallbackLabel?: string
  icon?: SFSymbol
  iconSize?: number
  leading?: ReactElement
  active: boolean
  variant?: FilterPillVariant
  badge?: number
  trailing?: FilterPillTrailing
  onPress?: () => void
  onClear?: () => void
  clearLabel?: string
  accessibilityLabel: string
  accessibilityActions?: AccessibilityActionInfo[]
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void
  wrapLabel?: (content: ReactElement) => ReactElement
  entering?: EntryOrExitLayoutType
  exiting?: EntryOrExitLayoutType
}

const HEIGHT = 36
const BORDER_WIDTH = 1.5
const INNER_HEIGHT = HEIGHT - BORDER_WIDTH * 2
const GLYPH_SIZE = 17
const CHEVRON_SIZE = 10
const CLEAR_SIZE = 10
const CLEAR_PADDING_RIGHT = 10
const LABEL_GAP = 6
const LABEL_PADDING = 13
const LEADING_PADDING = 4
const LEADING_PADDING_RIGHT = 12
const TOGGLE_DURATION = 180
const LABEL_MAX_WIDTH = 160
const BADGE_SIZE = 20

const TRANSPARENT = 'transparent'

const CLEAR_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 8 }

const FilterPill = ({
  label,
  fallbackLabel,
  icon,
  iconSize = GLYPH_SIZE,
  leading,
  active,
  variant = 'glass',
  badge = 0,
  trailing = 'none',
  onPress,
  onClear,
  clearLabel,
  accessibilityLabel,
  accessibilityActions,
  onAccessibilityAction,
  wrapLabel,
  entering,
  exiting,
}: FilterPillProps) => {
  const motion = useMotion()
  const scheme = useResolvedColorScheme()
  const progress = useSharedValue(active ? 1 : 0)
  const [labelOverflows, setLabelOverflows] = useState(false)

  const isSolid = variant === 'solid'
  const toneIndex = scheme === 'dark' ? 1 : 0
  const inactiveTextColor = paletteTones.ink[toneIndex]
  const restingBorderColor = paletteTones.dividerStrong[toneIndex]
  const activeBorderColor = paletteTones.action[toneIndex]
  const activeTextColor = paletteTones.onAction[toneIndex]
  const foreground = isSolid ? palette.background : active ? palette.onAction : palette.ink
  const showClear = active && trailing === 'clear'
  const displayLabel = labelOverflows && fallbackLabel ? fallbackLabel : label

  useEffect(() => {
    progress.value = withTiming(active ? 1 : 0, { duration: motion.layout ? TOGGLE_DURATION : 0 })
  }, [active, motion.layout, progress])

  const frostStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }))
  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1], [inactiveTextColor, activeTextColor]),
  }))
  // The active fill sits on the bordered view itself; a separate inner fill leaves a seam of frost under the border.
  const borderStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(progress.value, [0, 1], [restingBorderColor, activeBorderColor]),
    backgroundColor: interpolateColor(progress.value, [0, 1], [TRANSPARENT, activeBorderColor]),
  }))

  const handlePress = useCallback(() => {
    lightHaptic()
    onPress?.()
  }, [onPress])

  const handleClear = useCallback(() => {
    lightHaptic()
    onClear?.()
  }, [onClear])

  const handleProbeLayout = useCallback(
    (event: NativeSyntheticEvent<TextLayoutEventData>) => setLabelOverflows(event.nativeEvent.lines.length > 1),
    [],
  )

  const segmentStyle = useMemo(() => {
    if (icon && !label) return [styles.segment, styles.iconSegment]
    if (leading) return [styles.segment, styles.leadingSegment]

    return [styles.segment, styles.labelSegment, showClear && styles.clearableSegment]
  }, [icon, label, leading, showClear])
  const labelTextStyle = useMemo(
    () => [typography.chip, isSolid ? styles.solidLabel : textStyle, styles.label],
    [isSolid, textStyle],
  )

  const segment = (
    <View style={segmentStyle}>
      {leading}
      {icon ? <SymbolView name={icon} size={iconSize} weight="semibold" tintColor={foreground} /> : null}
      {displayLabel ? (
        <Animated.Text style={labelTextStyle} numberOfLines={1}>
          {displayLabel}
        </Animated.Text>
      ) : null}
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      {trailing === 'chevron' ? (
        <SymbolView name="chevron.down" size={CHEVRON_SIZE} weight="bold" tintColor={palette.textSecondary} />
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
  )

  const pressableSegment = (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active }}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
    >
      {segment}
    </Pressable>
  )

  return (
    <Animated.View
      layout={motion.layout}
      entering={entering}
      exiting={exiting}
      style={isSolid ? SOLID_CONTAINER_STYLE : [styles.container, borderStyle]}
    >
      {isSolid ? null : (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, frostStyle]}>
          <FrostedSurface />
        </Animated.View>
      )}
      <View style={styles.clip}>
        {wrapLabel ? wrapLabel(segment) : pressableSegment}
        {showClear ? (
          <Animated.View entering={motion.fade} exiting={motion.exiting}>
            <Pressable
              onPress={handleClear}
              hitSlop={CLEAR_HIT_SLOP}
              style={styles.clear}
              accessibilityRole="button"
              accessibilityLabel={clearLabel}
            >
              <SymbolView name="xmark" size={CLEAR_SIZE} weight="bold" tintColor={palette.onAction} />
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: { height: HEIGHT, borderRadius: HEIGHT / 2, borderWidth: BORDER_WIDTH },
  solid: { backgroundColor: palette.ink, borderColor: TRANSPARENT },
  clip: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: HEIGHT / 2, overflow: 'hidden' },
  segment: { height: INNER_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: LABEL_GAP },
  labelSegment: { paddingLeft: LABEL_PADDING, paddingRight: LABEL_PADDING },
  clearableSegment: { paddingRight: LABEL_GAP },
  leadingSegment: { paddingLeft: LEADING_PADDING, paddingRight: LEADING_PADDING_RIGHT },
  iconSegment: { width: HEIGHT },
  label: { maxWidth: LABEL_MAX_WIDTH },
  solidLabel: { color: palette.background },
  probe: { ...typography.chip, position: 'absolute', width: LABEL_MAX_WIDTH, opacity: 0 },
  badge: {
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.action,
  },
  badgeText: { ...typography.badge, fontWeight: '700', color: palette.onAction },
  clear: { height: INNER_HEIGHT, paddingRight: CLEAR_PADDING_RIGHT, justifyContent: 'center' },
})

const SOLID_CONTAINER_STYLE = [styles.container, styles.solid]

export default memo(FilterPill)
