import { parseMonth } from '../../routing/routeState'
import { startOfWeek } from './weekUtils'

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

const SWAP_PARAM = 'swap'

/** The entry id Home asked to swap (`?swap=<entryId>`), if any. */
export const readSwapId = (search: string): string | null =>
  new URLSearchParams(search).get(SWAP_PARAM) || null

export const weekPath = (week: string, currentWeek: string): string =>
  week === currentWeek ? '/plan' : `/plan?week=${week}`

/**
 * The week the URL asks for: `?week=` (snapped to a week start), a legacy `?month=` (its first
 * week), or the current week. `canonical` is the path to show instead when the URL isn't it.
 * A `swap` param is not part of the week's identity: it is ignored for that check and kept on
 * any canonical redirect until the page consumes it.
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

  const swapId = readSwapId(search)
  let weekSearch = search
  if (swapId !== null) {
    params.delete(SWAP_PARAM)
    const rest = params.toString()
    weekSearch = rest ? `?${rest}` : ''
  }

  const canonical = weekPath(week, currentWeek)
  if (canonical === `/plan${weekSearch}`) return { week, canonical: null }

  const keepSwap =
    swapId === null
      ? ''
      : `${canonical.includes('?') ? '&' : '?'}${SWAP_PARAM}=${encodeURIComponent(swapId)}`

  return { week, canonical: `${canonical}${keepSwap}` }
}
