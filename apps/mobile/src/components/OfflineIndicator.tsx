import { memo, useEffect } from 'react'
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useResolvedColorScheme } from '../context/ColorSchemeContext'
import { useIsOffline } from '../hooks/useIsOffline'
import { paletteTones, typography, useMotion } from '../theme'

const ICON_SIZE = 13

const OfflineIndicator = () => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const scheme = useResolvedColorScheme()
  const { cardEntering, cardExiting } = useMotion()
  const offline = useIsOffline()

  useEffect(() => {
    if (offline) AccessibilityInfo.announceForAccessibility(t('offline.indicator'))
  }, [offline, t])

  if (!offline) return null

  const backgroundColor = scheme === 'dark' ? paletteTones.error[1] : paletteTones.error[0]

  return (
    <View style={[styles.wrapper, { top: insets.top + 4 }]} pointerEvents="none">
      <Animated.View
        style={[styles.pill, { backgroundColor }]}
        entering={cardEntering}
        exiting={cardExiting}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <SymbolView name="wifi.slash" size={ICON_SIZE} tintColor="#FFFFFF" />
        <Text style={styles.text}>{t('offline.indicator')}</Text>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  text: { ...typography.pillMedium, fontWeight: '600', color: '#FFFFFF' },
})

export default memo(OfflineIndicator)
