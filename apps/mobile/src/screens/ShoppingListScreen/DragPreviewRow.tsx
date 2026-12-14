import { memo, useEffect, useMemo, useRef } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText, CheckboxCircle } from '../../components/ui'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { displayItemText } from './helpers'
import { dragDebug } from './dragDebug'
import { styles } from './styles'

interface DragPreviewRowProps {
  text: string
  debugId?: string
  width?: number
  height?: number
}

const DragPreviewRow = ({ text, debugId, width, height }: DragPreviewRowProps) => {
  const ref = useRef<View>(null)
  const { t } = useTranslation()

  // The hover mounts outside the list's view tree, so colours are resolved to the app scheme instead of left as dynamic system colours.
  const outlineColor = useResolvedTone('outlineSubtle')
  const surfaceColor = useResolvedTone('card')
  const inkColor = useResolvedTone('ink')

  const displayText = useMemo(() => displayItemText(text, t), [text, t])
  const liftedStyle = useMemo(
    () => [styles.liftedRow, { width, height, borderColor: outlineColor, backgroundColor: surfaceColor }],
    [width, height, outlineColor, surfaceColor],
  )
  const textStyle = useMemo(() => [styles.flex, { color: inkColor }], [inkColor])

  dragDebug('previewRender', { id: debugId, text, width, height, backgroundColor: surfaceColor, textColor: inkColor, borderColor: outlineColor })

  useEffect(() => {
    const measure = (event: string) => ref.current?.measureInWindow((x, y, w, h) => dragDebug(event, { id: debugId, windowFrame: { x, y, w, h } }))
    dragDebug('previewMount', { id: debugId })
    measure('previewWindowFrame')
    const timer = setTimeout(() => measure('previewWindowFrame+300ms'), 300)
    return () => {
      clearTimeout(timer)
      dragDebug('previewUnmount', { id: debugId })
    }
  }, [debugId])

  return (
    <View
      ref={ref}
      style={liftedStyle}
      collapsable={false}
      onLayout={(event) => dragDebug('previewLayout', { id: debugId, layout: event.nativeEvent.layout })}
    >
      <View style={styles.liftedRowContent}>
        <CheckboxCircle checked={false} />
        <AppText variant="bodyLarge" style={textStyle}>{displayText}</AppText>
      </View>
    </View>
  )
}

export default memo(DragPreviewRow)
