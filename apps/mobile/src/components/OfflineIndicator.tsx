import { memo, useEffect } from 'react'
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native'
import Animated, {
  FadeIn,
  interpolate,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useResolvedColorScheme } from '../context/ColorSchemeContext'
import { NAV_BAR_HEIGHT } from '../hooks/useTabScreenInsets'
import { useConnectionPill, type ConnectionPillPhase } from '../hooks/useConnectionPill'
import { paletteTones, typography, useMotion } from '../theme'

const ICON_SIZE = 14
const PHASE_INDEX: Record<Exclude<ConnectionPillPhase, 'hidden'>, number> = {
  offline: 0,
  syncing: 1,
  synced: 2,
}
const MORPH_MS = 280

// Pill surface + foreground per phase [offline, syncing, synced], light and dark.
const PILL_COLORS = {
  light: {
    bg: [paletteTones.error[0], paletteTones.popoverSurface[0], paletteTones.success[0]],
    fg: ['#FFFFFF', paletteTones.ink[0], '#FFFFFF'],
  },
  dark: {
    bg: [paletteTones.error[1], paletteTones.popoverSurface[1], paletteTones.success[1]],
    fg: ['#FFFFFF', paletteTones.ink[1], '#10261A'],
  },
}

const OfflineIndicator = () => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const scheme = useResolvedColorScheme()
  const reduceMotion = useReducedMotion()
  const { cardEntering, cardExiting } = useMotion()
  const { phase, pendingCount } = useConnectionPill()
  const progress = useSharedValue(0)
  const colors = PILL_COLORS[scheme === 'dark' ? 'dark' : 'light']

  const label =
    phase === 'offline'
      ? t('offline.indicator')
      : phase === 'syncing'
        ? pendingCount > 0
          ? t('offline.syncing', { count: pendingCount })
          : t('offline.syncingUnknown')
        : t('offline.synced')

  useEffect(() => {
    if (phase === 'hidden') return
    const target = PHASE_INDEX[phase]
    progress.value = reduceMotion ? target : withTiming(target, { duration: MORPH_MS })
  }, [phase, progress, reduceMotion])

  // Announce on phase change only, not on every count tick.
  useEffect(() => {
    if (phase === 'offline') AccessibilityInfo.announceForAccessibility(t('offline.indicator'))
    else if (phase === 'syncing') AccessibilityInfo.announceForAccessibility(t('offline.syncingUnknown'))
    else if (phase === 'synced') AccessibilityInfo.announceForAccessibility(t('offline.synced'))
  }, [phase, t])

  const pillStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1, 2], colors.bg),
    borderColor: interpolateColor(progress.value, [0, 1, 2], [colors.bg[0], paletteTones.ring[scheme === 'dark' ? 1 : 0], colors.bg[2]]),
  }))
  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1, 2], colors.fg),
  }))
  const offlineIcon = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0, 0.6], [1, 0], 'clamp') }))
  const syncingIcon = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.4, 1, 1.6], [0, 1, 0], 'clamp'),
  }))
  const syncedIcon = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [1.4, 2], [0, 1], 'clamp') }))

  if (phase === 'hidden') return null

  return (
    <View style={[styles.wrapper, { top: insets.top }]} pointerEvents="none">
      <Animated.View
        style={[styles.pill, pillStyle]}
        entering={cardEntering}
        exiting={cardExiting}
        layout={reduceMotion ? undefined : LinearTransition.duration(MORPH_MS)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <View style={styles.iconBox}>
          <Animated.View style={[styles.iconLayer, offlineIcon]}>
            <SymbolView name="wifi.slash" size={ICON_SIZE} tintColor={colors.fg[0]} />
          </Animated.View>
          <Animated.View style={[styles.iconLayer, syncingIcon]}>
            <ActivityIndicator size="small" color={colors.fg[1]} style={styles.spinner} />
          </Animated.View>
          <Animated.View style={[styles.iconLayer, syncedIcon]}>
            <SymbolView name="checkmark.circle.fill" size={ICON_SIZE + 1} tintColor={colors.fg[2]} />
          </Animated.View>
        </View>
        <Animated.Text
          key={phase}
          entering={reduceMotion ? undefined : FadeIn.duration(180).delay(60)}
          numberOfLines={1}
          style={[styles.text, textStyle]}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: NAV_BAR_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '92%',
    paddingLeft: 10,
    paddingRight: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 6,
  },
  iconBox: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  iconLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  spinner: { transform: [{ scale: 0.7 }] },
  text: { ...typography.pillMedium, fontWeight: '600', flexShrink: 1 },
})

export default memo(OfflineIndicator)
