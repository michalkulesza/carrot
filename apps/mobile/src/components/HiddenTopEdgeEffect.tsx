import type { ReactElement } from 'react'
import { Platform, StyleSheet } from 'react-native'
import { ScrollViewMarker } from 'react-native-screens/experimental'

interface HiddenTopEdgeEffectProps {
  children: ReactElement
}

const HIDDEN_TOP_EDGE_EFFECT = { top: 'hidden' } as const

// The stack's scrollEdgeEffects only reach a scroll view that exists when options apply; this targets a late-mounted one directly.
const HiddenTopEdgeEffect = ({ children }: HiddenTopEdgeEffectProps) => {
  if (Platform.OS !== 'ios') return children

  return (
    <ScrollViewMarker style={styles.fill} scrollEdgeEffects={HIDDEN_TOP_EDGE_EFFECT}>
      {children}
    </ScrollViewMarker>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
})

export default HiddenTopEdgeEffect
