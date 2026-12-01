import { memo } from 'react'
import { AppText } from '../../components/ui'
import Animated from 'react-native-reanimated'
import { useAnnounce } from '../../hooks/useAnnounce'
import { useMotion } from '../../theme'

const InlineError = ({ message }: { message: string | null }) => {
  const { entering, exiting, layout } = useMotion()

  useAnnounce(message)

  if (!message) return null

  return (
    <Animated.View entering={entering} exiting={exiting} layout={layout} accessibilityLiveRegion="polite">
      <AppText variant="meta" tone="glassError">
        {message}
      </AppText>
    </Animated.View>
  )
}

export default memo(InlineError)
