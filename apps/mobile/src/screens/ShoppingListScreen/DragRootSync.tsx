import { useCallback, useRef, type ReactNode } from 'react'
import { View } from 'react-native'
import { useDraxContext } from 'react-native-drax'
import { styles } from './styles'

// Drax measures its root once on layout; if the screen sat mid-transition or under a moving header then, every hover is
// placed with a stale offset (off-screen, so the dragged row looks empty). Re-measure on each touch, well before the long press fires.
const DragRootSync = ({ children }: { children: ReactNode }) => {
  const { rootOffsetSV } = useDraxContext()
  const rootRef = useRef<View>(null)

  const handleTouchStart = useCallback(() => {
    rootRef.current?.measure((_x, _y, _width, _height, pageX, pageY) => {
      const current = rootOffsetSV.value
      if (current.x !== pageX || current.y !== pageY) rootOffsetSV.value = { x: pageX, y: pageY }
    })
  }, [rootOffsetSV])

  return (
    <View ref={rootRef} style={styles.flex} collapsable={false} onTouchStart={handleTouchStart}>
      {children}
    </View>
  )
}

export default DragRootSync
