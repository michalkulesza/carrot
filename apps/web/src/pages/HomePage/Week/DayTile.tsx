import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { MealPlanEntry } from '@carrot/shared/types'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
import { entryTitle } from '../../MealPlanPage/dishEntry'
import DishMenuButton from '../DishMenuButton'
import { formatDayShort, pickTonight } from '../helpers'
import { FOCUS_RING, HAIRLINE, HOVER_TRANSITION } from '../styles'
import { useRepeatGuard } from '../useRepeatGuard'
import DayTileArt from './DayTileArt'

const TODAY_RING =
  'shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--color-action)_35%,transparent)]'
const TODAY_RING_HOVER =
  'hover:shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--color-action)_60%,transparent)]'
/** Always visible on touch; on fine pointers it fades in on hover, focus and while its menu is open. */
const MENU_TRIGGER = `absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-surface-raised text-ink-secondary shadow-button hover:bg-control hover:text-ink active:bg-control-hover pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 aria-expanded:opacity-100 ${HOVER_TRANSITION} ${FOCUS_RING}`

interface DayTileProps {
  date: string
  entries: readonly MealPlanEntry[]
  isToday: boolean
  todayIso: string
  locale: string
  weekStartDay: number
}

/** One day of the week strip. A multi-dish day shows its first recipe dish, and the menu acts on that dish. */
const DayTile = ({
  date,
  entries,
  isToday,
  todayIso,
  locale,
  weekStartDay,
}: DayTileProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { openRecipe } = useRouteNavigation()
  const repeated = useRepeatGuard()
  const pick = pickTonight(entries)
  const entry = pick?.entry ?? null
  const day = formatDayShort(date, locale)
  const name = entry ? entryTitle(entry) : t('webHome.week.free')
  const more = pick && pick.moreCount > 0 ? ` +${pick.moreCount}` : ''
  // A free day has no label: its name comes from its visible text ("Mon 14 + Plan Free"), so
  // the name always contains what is on screen.
  const label = entry ? `${day}: ${name}${more}` : undefined

  const handleClick = () => {
    if (repeated()) return

    if (entry?.recipe) openRecipe(entry.recipe.id)
    else navigate('/plan')
  }

  const surface = isToday
    ? `bg-action-tint ${TODAY_RING} ${TODAY_RING_HOVER}`
    : `bg-surface-raised ${HAIRLINE} hover:bg-row-hover hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)]`

  return (
    <div className="group relative flex min-w-21 flex-1">
      <button
        type="button"
        onClick={handleClick}
        aria-label={label}
        aria-current={isToday ? 'date' : undefined}
        className={`flex min-w-0 flex-1 cursor-pointer flex-col gap-2 rounded-2xl p-2.5 text-left transition-[background-color,box-shadow] duration-200 motion-reduce:transition-none ${surface} ${FOCUS_RING}`}
      >
        <span
          className={`truncate text-label font-extrabold uppercase tracking-caps ${
            entry ? 'pr-6' : ''
          } ${isToday ? 'text-action-ink' : 'text-ink-secondary'}`}
        >
          {day}
        </span>
        {/* Spaces between the parts keep the tile's printed text readable as words ("Thu 17 Pizza"). */}{' '}
        <DayTileArt entry={entry} />{' '}
        <span
          title={name}
          className={`truncate text-caption-lg font-bold ${
            entry ? 'text-ink' : 'text-ink-secondary'
          }`}
        >
          {name}
          {more && (
            <span className="font-semibold text-ink-secondary">{more}</span>
          )}
        </span>
      </button>
      {entry && (
        <DishMenuButton
          entry={entry}
          todayIso={todayIso}
          weekStartDay={weekStartDay}
          locale={locale}
          iconSize={14}
          className={MENU_TRIGGER}
        />
      )}
    </div>
  )
}

export default DayTile
