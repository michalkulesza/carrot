import { toast } from '@heroui/react'
import { errorMessage } from '@carrot/shared/api/errorMessage'
import i18n from '../../i18n'
import { webClient } from '../../api/client'

const REVOKE_DELAY_MS = 1000
let exporting = false

/** Downloads the XLSX of the days `start`..`end` (inclusive); ignores clicks while one is running. */
export const exportMealPlan = async (
  start: string,
  end: string,
  lang: string,
  weekStart: number
) => {
  if (exporting) return

  exporting = true
  try {
    const blob = await webClient.exportMealPlanXlsx(start, end, lang, weekStart)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `meal-plan-${start}-${end}.xlsx`
    a.click()
    // Safari/Firefox can cancel the download if the URL is revoked straight away.
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
  } catch (err) {
    toast.danger(errorMessage(err, i18n.t, 'mealPlan.exportFailed'), {
      timeout: 3000,
    })
  } finally {
    exporting = false
  }
}

/** "Wed 9" for an ISO "YYYY-MM-DD" date. */
export const formatDayLabel = (isoDate: string, locale: string): string => {
  const [year = NaN, month = NaN, day = NaN] = isoDate.split('-').map(Number)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
    new Date(year, month - 1, day)
  )

  return `${weekday} ${day}`
}
