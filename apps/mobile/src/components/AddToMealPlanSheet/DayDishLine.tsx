import { memo } from 'react'
import { Text } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { useMotion } from '../../theme'
import DishThumb from '../DishThumb'
import { getEntryTitle } from '../../features/mealPlan/weeks'
import { styles } from './styles'

interface DayDishLineProps {
  entry: MealPlanEntry
  isCurrent: boolean
  isAdded: boolean
}

const DayDishLine = ({ entry, isCurrent, isAdded }: DayDishLineProps) => {
  const { t } = useTranslation()
  const motion = useMotion()

  const titleStyle = [styles.dishTitle, isCurrent && styles.dishTitleCurrent]
  const entering = isAdded ? motion.rowEntering : undefined
  const exiting = isCurrent ? motion.rowExiting : undefined
  const layout = isCurrent ? motion.rowLayout : undefined

  return (
    <Animated.View style={styles.dishLine} entering={entering} exiting={exiting} layout={layout}>
      <DishThumb entry={entry} variant="chip" />
      <Text style={titleStyle} numberOfLines={1}>
        {getEntryTitle(entry)}
      </Text>
      {isAdded ? <Text style={styles.addedBadge}>{t('mealPlan.addedBadge')}</Text> : null}
    </Animated.View>
  )
}

export default memo(DayDishLine)
