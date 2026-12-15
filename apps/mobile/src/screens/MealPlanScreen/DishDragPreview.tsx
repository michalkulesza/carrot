import { memo, useMemo } from 'react'
import { Text, View } from 'react-native'
import type { MealPlanEntry } from '@carrot/shared/types'
import DishThumb from '../../components/DishThumb'
import { dragLiftStyles, useDragLiftColors } from '../../components/ui/dragLift'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { getEntryTitle } from '../../features/mealPlan/weeks'
import { styles } from './styles'

interface DishDragPreviewProps {
  entry: MealPlanEntry
  width?: number
  height?: number
}

const DishDragPreview = ({ entry, width, height }: DishDragPreviewProps) => {
  const colors = useDragLiftColors()
  const inkColor = useResolvedTone('ink')
  const cardStyle = useMemo(
    () => [dragLiftStyles.card, styles.dragPreview, { width, minHeight: height, ...colors }],
    [width, height, colors],
  )
  const titleStyle = useMemo(() => [styles.dishTitle, styles.dragPreviewTitle, { color: inkColor }], [inkColor])

  return (
    <View style={cardStyle} collapsable={false}>
      <DishThumb entry={entry} />
      <Text style={titleStyle} numberOfLines={2}>
        {getEntryTitle(entry)}
      </Text>
    </View>
  )
}

export default memo(DishDragPreview)
