import { formatMonthLong } from '@carrot/shared/utils/dateUtils'
import i18n from '../../i18n'

/** Downloads the XLSX export of the month `YYYY-MM`. */
export const exportMealPlan = async (monthStr: string) => {
  const res = await fetch(`/api/export/meal-plan.xlsx?month=${monthStr}`)
  if (!res.ok) return

  const [year, month] = monthStr.split('-').map(Number)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const monthName = formatMonthLong(new Date(year, month - 1, 1), i18n.language)

  const a = document.createElement('a')
  a.href = url
  a.download = `meal-plan-${monthStr}-${monthName}.xlsx`
  a.click()
  URL.revokeObjectURL(url)
}

/** "Wed 9" for an ISO "YYYY-MM-DD" date. */
export const formatDayLabel = (isoDate: string, locale: string): string => {
  const [year, month, day] = isoDate.split('-').map(Number)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
    new Date(year, month - 1, day)
  )

  return `${weekday} ${day}`
}
