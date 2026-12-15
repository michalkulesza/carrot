import { memo, useMemo } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText, CheckboxCircle } from '../../components/ui'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { displayItemText } from './helpers'
import { styles } from './styles'

interface DragPreviewRowProps {
  text: string
  width?: number
  height?: number
}

const DragPreviewRow = ({ text, width, height }: DragPreviewRowProps) => {
  const { t } = useTranslation()

  // The hover mounts outside the list's view tree, so colours are resolved to the app scheme instead of left as dynamic system colours.
  const outlineColor = useResolvedTone('outlineSubtle')
  const surfaceColor = useResolvedTone('card')
  const inkColor = useResolvedTone('ink')
  const shadowColor = useResolvedTone('menuShadow')

  const displayText = useMemo(() => displayItemText(text, t), [text, t])
  const liftedStyle = useMemo(
    () => [styles.liftedRow, { width, height, borderColor: outlineColor, backgroundColor: surfaceColor, shadowColor }],
    [width, height, outlineColor, surfaceColor, shadowColor],
  )
  const textStyle = useMemo(() => [styles.flex, { color: inkColor }], [inkColor])

  return (
    <View style={liftedStyle} collapsable={false}>
      <View style={styles.liftedRowContent}>
        <CheckboxCircle checked={false} />
        <AppText variant="bodyLarge" style={textStyle}>{displayText}</AppText>
      </View>
    </View>
  )
}

export default memo(DragPreviewRow)
