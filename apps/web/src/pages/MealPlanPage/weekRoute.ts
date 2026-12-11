import { parseMonth } from '../../routing/routeState'
import { startOfWeek } from './weekUtils'

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export const weekPath = (week: string, currentWeek: string): string =>
  week === currentWeek ? '/plan' : `/plan?week=${week}`

/**
 * The week the URL asks for: `?week=` (snapped to a week start), a legacy `?month=` (its first
 * week), or the current week. `canonical` is the path to show instead when the URL isn't it.
 */
export const resolveWeek = (
  search: string,
  currentWeek: string,
  weekStartDay: number
): { week: string; canonical: string | null } => {
  const params = new URLSearchParams(search)
  const weekParam = params.get('week')
  const monthParam = params.get('month')

  let week = currentWeek
  if (weekParam && ISO_DATE.test(weekParam)) {
    week = startOfWeek(weekParam, weekStartDay)
  } else if (!weekParam && monthParam && parseMonth(monthParam, '')) {
    week = startOfWeek(`${monthParam}-01`, weekStartDay)
  }

  const canonical = weekPath(week, currentWeek)
  const current = `/plan${search}`

  return { week, canonical: canonical === current ? null : canonical }
}
