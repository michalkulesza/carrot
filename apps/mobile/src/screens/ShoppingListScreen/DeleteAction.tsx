import { memo, useEffect, useMemo } from 'react'
import { Pressable } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import { palette } from '../../theme'
import { DELETE_ACTION_WIDTH, styles } from './styles'

interface DeleteActionProps {
  label: string
  translation: SharedValue<number>
  armed: SharedValue<boolean>
  onBindTranslation: (translation: SharedValue<number>) => void
  onPress: () => void
}

// Fixed-width icon hit area pinned to the leading edge; the red fill stretches left while the delete is armed.
const DeleteAction = ({ label, translation, armed, onBindTranslation, onPress }: DeleteActionProps) => {
  useEffect(() => onBindTranslation(translation), [translation, onBindTranslation])

  const fillStyle = useAnimatedStyle(() => ({
    width: armed.value ? Math.max(DELETE_ACTION_WIDTH, -translation.value) : DELETE_ACTION_WIDTH,
  }), [armed, translation])
  const containerStyle = useMemo(() => [styles.deleteAction, fillStyle], [fillStyle])

  return (
    <Animated.View style={containerStyle}>
      <Pressable style={styles.deleteActionHit} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        <SymbolView name="trash" size={18} weight="semibold" tintColor={palette.onImage} />
      </Pressable>
    </Animated.View>
  )
}

export default memo(DeleteAction)
