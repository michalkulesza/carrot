import { memo, useEffect, useMemo } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import { palette } from '../../theme'
import { SWIPE_ACTION_WIDTH } from './useSwipeAction'

interface SwipeActionProps {
  label: string
  icon: SFSymbol
  color: string
  translation: SharedValue<number>
  armed: SharedValue<boolean>
  onBindTranslation: (translation: SharedValue<number>) => void
  onPress: () => void
}

// Fixed-width icon hit area pinned to the leading edge; the fill stretches left while the action is armed.
const SwipeAction = ({ label, icon, color, translation, armed, onBindTranslation, onPress }: SwipeActionProps) => {
  useEffect(() => onBindTranslation(translation), [translation, onBindTranslation])

  const fillStyle = useAnimatedStyle(() => ({
    width: armed.value ? Math.max(SWIPE_ACTION_WIDTH, -translation.value) : SWIPE_ACTION_WIDTH,
  }), [armed, translation])
  const containerStyle = useMemo(() => [styles.action, { backgroundColor: color }, fillStyle], [color, fillStyle])

  return (
    <Animated.View style={containerStyle}>
      <Pressable style={styles.hit} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        <SymbolView name={icon} size={18} weight="semibold" tintColor={palette.onImage} />
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  action: { flexDirection: 'row', overflow: 'hidden' },
  hit: { width: SWIPE_ACTION_WIDTH, alignItems: 'center', justifyContent: 'center' },
})

export default memo(SwipeAction)
