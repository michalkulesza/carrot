import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import { palette } from '../../theme'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { useCheckProgress } from '../ui/checkboxShared'

const SIZE = 22
const RING = 2
const TICK_SIZE = 12
const TICK_START_SCALE = 0.4

interface TaxonomyCheckboxProps {
  checked: boolean
}

const TaxonomyCheckbox = ({ checked }: TaxonomyCheckboxProps) => {
  const progress = useCheckProgress(checked)
  const ringColor = useResolvedTone('checkboxRing')

  const fillStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: TICK_START_SCALE + (1 - TICK_START_SCALE) * progress.value }],
  }))

  return (
    <View style={[styles.box, { borderColor: ringColor }]}>
      <Animated.View style={[styles.fill, fillStyle]}>
        <SymbolView name="checkmark" size={TICK_SIZE} weight="bold" tintColor={palette.onAction} />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    width: SIZE,
    height: SIZE,
    borderRadius: 7,
    borderWidth: RING,
    backgroundColor: palette.background,
  },
  fill: {
    ...StyleSheet.absoluteFill,
    margin: -RING,
    borderRadius: 7,
    backgroundColor: palette.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
})

export default memo(TaxonomyCheckbox)
