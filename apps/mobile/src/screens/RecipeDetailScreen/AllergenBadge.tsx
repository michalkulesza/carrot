import { memo } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { palette, useMotion } from '../../theme'
import { styles } from './styles'

interface AllergenBadgeProps {
  label?: string
  accessibilityLabel: string
  checking?: boolean
}

const AllergenBadge = ({ label, accessibilityLabel, checking = false }: AllergenBadgeProps) => {
  const { fade, exiting } = useMotion()

  if (checking) {
    return (
      <Animated.View
        entering={fade}
        exiting={exiting}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={accessibilityLabel}
        style={styles.allergenBadgeWrapper}
      >
        <View style={styles.allergenBadge}>
          <ActivityIndicator size="small" color={palette.allergenText} style={styles.allergenBadgeSpinner} />
        </View>
      </Animated.View>
    )
  }

  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={styles.allergenBadgeWrapper}>
      <View style={styles.allergenBadge}>
        <Text style={styles.allergenBadgeText}>{label}</Text>
      </View>
    </View>
  )
}

export default memo(AllergenBadge)
