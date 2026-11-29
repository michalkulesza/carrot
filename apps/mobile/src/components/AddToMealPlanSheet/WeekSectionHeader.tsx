import { memo } from 'react'
import { Text, View } from 'react-native'
import { formatWeekRange } from '../../features/mealPlan/weeks'
import { styles } from './styles'

interface WeekSectionHeaderProps {
  label: string
  startIso: string
  locale: string
  isCurrent: boolean
  isFirst: boolean
}

const WeekSectionHeader = ({ label, startIso, locale, isCurrent, isFirst }: WeekSectionHeaderProps) => {
  const containerStyle = [styles.weekHeader, isFirst && styles.weekHeaderFirst]
  const labelStyle = [styles.weekLabel, isCurrent && styles.weekLabelCurrent]
  const range = formatWeekRange(startIso, locale)

  return (
    <View style={containerStyle} accessibilityRole="header">
      <Text style={labelStyle}>{label}</Text>
      {range === label ? null : <Text style={styles.weekRange}>{range}</Text>}
    </View>
  )
}

export default memo(WeekSectionHeader)
