import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { MealPlanWeek } from '../../features/mealPlan/useMealPlanWeeks'
import DayListScroll from './DayListScroll'
import { styles } from './styles'

interface DayListProps {
  isLoading: boolean
  weeks: MealPlanWeek[]
  todayIso: string
  selectedIso: string
  locale: string
  recipeId: string
  addedDates: ReadonlySet<string>
  onSelectDay: (iso: string) => void
  onShowNextWeek: () => void
  onReady: () => void
}

const DayList = ({ isLoading, ...listProps }: DayListProps) => {
  const { onReady } = listProps

  useEffect(() => {
    if (isLoading) onReady()
  }, [isLoading, onReady])

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator />
      </View>
    )
  }

  return <DayListScroll {...listProps} />
}

export default DayList
