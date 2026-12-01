import { memo } from 'react'
import { StyleSheet } from 'react-native'
import Animated from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import { AppText } from '../../components/ui'
import { useAnnounce } from '../../hooks/useAnnounce'
import { palette, space, useMotion } from '../../theme'

const ICON_SIZE = 16

const InlineError = ({ message }: { message: string | null }) => {
  const { entering, exiting, layout } = useMotion()

  useAnnounce(message)

  if (!message) return null

  return (
    <Animated.View
      entering={entering}
      exiting={exiting}
      layout={layout}
      accessibilityLiveRegion="polite"
      style={styles.row}
    >
      <SymbolView name="exclamationmark.circle.fill" size={ICON_SIZE} tintColor={palette.error} />
      <AppText variant="meta" tone="error" style={styles.message}>
        {message}
      </AppText>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  message: { flex: 1, fontWeight: '600' },
})

export default memo(InlineError)
