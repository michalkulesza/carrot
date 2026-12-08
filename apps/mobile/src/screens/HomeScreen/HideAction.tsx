import { memo, useEffect, useMemo } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import { AppText } from '../../components/ui'
import { palette, radius, space } from '../../theme'

const TILE_WIDTH = 96
export const HIDE_ACTION_WIDTH = TILE_WIDTH + space.sm

interface HideActionProps {
  label: string
  translation: SharedValue<number>
  armed: SharedValue<boolean>
  onBindTranslation: (translation: SharedValue<number>) => void
  onPress: () => void
}

// Rounded tile set apart from the sliding card; it stretches left to fill the vacated space while the swipe is armed.
const HideAction = ({ label, translation, armed, onBindTranslation, onPress }: HideActionProps) => {
  useEffect(() => onBindTranslation(translation), [translation, onBindTranslation])

  const wrapStyle = useAnimatedStyle(() => ({
    width: armed.value ? Math.max(HIDE_ACTION_WIDTH, -translation.value) : HIDE_ACTION_WIDTH,
  }), [armed, translation])
  const containerStyle = useMemo(() => [styles.wrap, wrapStyle], [wrapStyle])

  return (
    <Animated.View style={containerStyle}>
      <Pressable style={styles.tile} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        <SymbolView name="xmark" size={16} weight="semibold" tintColor={palette.error} />
        <AppText variant="badge" tone="error" style={styles.label}>{label}</AppText>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', paddingLeft: space.sm, overflow: 'hidden' },
  tile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    borderRadius: radius.card,
    backgroundColor: palette.errorBg,
  },
  label: { fontSize: 12.5 },
})

export default memo(HideAction)
