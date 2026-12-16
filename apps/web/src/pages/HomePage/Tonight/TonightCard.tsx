import { useTranslation } from 'react-i18next'
import { entryTitle } from '../../MealPlanPage/dishEntry'
import { formatCookingTime } from '../../../utils/formatCookingTime'
import { formatDayShort, tonightKind, type TonightPick } from '../helpers'
import TonightButtons from './TonightButtons'
import TonightThumb from './TonightThumb'

interface TonightCardProps {
  pick: TonightPick
  todayIso: string
  weekStartDay: number
}

const TonightCard = ({ pick, todayIso, weekStartDay }: TonightCardProps) => {
  const { t, i18n } = useTranslation()
  const { entry, moreCount } = pick
  const { recipe } = entry
  const title = entryTitle(entry)
  const kind = tonightKind(entry.date, todayIso)
  const label =
    kind === 'tonight'
      ? t('tonight.kicker')
      : kind === 'tomorrow'
        ? t('nextMeal.tomorrow')
        : null
  const day = formatDayShort(entry.date, i18n.language)
  const kicker = [
    label ? `${label} · ${day}` : day,
    moreCount > 0 ? t('webHome.tonight.more', { count: moreCount }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const meta = recipe
    ? [
        recipe.total_time_minutes === null
          ? null
          : formatCookingTime(recipe.total_time_minutes, t),
        recipe.servings
          ? t('webHome.tonight.serves', { count: recipe.servings })
          : null,
        entry.shopped_at ? t('webHome.tonight.gotEverything') : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : t('mealPlan.quickMeal')

  return (
    <section
      aria-label={t('webHome.tonight.title')}
      className="flex gap-4 rounded-3xl bg-home-tonight p-4.5 text-home-tonight-ink shadow-home-tonight lg:gap-5"
    >
      <TonightThumb src={recipe?.thumbnail_url ?? null} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="truncate text-xs font-extrabold uppercase tracking-widest text-action-ink">
          {kicker}
        </p>
        <h2
          className="line-clamp-2 text-2xl font-bold leading-tight lg:text-display"
          title={title}
        >
          {title}
        </h2>
        {meta && (
          <p className="truncate text-sm text-home-tonight-muted" title={meta}>
            {meta}
          </p>
        )}
        <TonightButtons
          entry={entry}
          todayIso={todayIso}
          weekStartDay={weekStartDay}
        />
      </div>
    </section>
  )
}

export default TonightCard
