import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useTodayIso } from '@carrot/shared/hooks/useTodayIso'
import { defaultWeekStartDay } from '@carrot/shared/utils/defaultWeekStart'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import InsightsPanelSkeleton from '../SidePanel/Insights/InsightsPanelSkeleton'
import WeekListSkeleton from '../WeekListSkeleton'
import { ICON_CART, ICON_MORE, ICON_PRINT, STEP_BOX } from '../planStyles'
import { useCachedWeekStartDay } from '../useCachedWeekStartDay'
import { weekLabelKey } from '../weekLabel'
import { resolveWeek } from '../weekRoute'
import { formatWeekRange, startOfWeek, weeksBetween } from '../weekUtils'

const BUTTON_FACE =
  'flex h-10.5 items-center rounded-thumb bg-surface-raised text-ink ring-1 ring-inset ring-line'
const STEP = `${STEP_BOX} text-ink-secondary`

/** The week the URL asks for; its dates are unknown until the first weekday is. */
const requestedWeek = (
  search: string,
  todayIso: string,
  weekStartDay: number | null
): { start: string | null; offset: number | null } => {
  if (weekStartDay === null) {
    const params = new URLSearchParams(search)
    const asksForWeek = params.has('week') || params.has('month')

    return { start: null, offset: asksForWeek ? null : 0 }
  }

  const currentWeek = startOfWeek(todayIso, weekStartDay)
  const { week } = resolveWeek(search, currentWeek, weekStartDay)

  return { start: week, offset: weeksBetween(currentWeek, week) }
}

/** The whole meal plan page while the session, household or preferences load. Decorative: the caller announces it. */
const MealPlanPageSkeleton = () => {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const { search } = useLocation()
  const todayIso = useTodayIso()
  const weekStartDay = useCachedWeekStartDay(defaultWeekStartDay(locale))
  const { start, offset } = requestedWeek(search, todayIso, weekStartDay)
  const labelKey = offset === null ? null : weekLabelKey(offset)

  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pb-24 pt-4 md:px-6 lg:h-[calc(100dvh-1rem)] lg:min-h-0 lg:pb-0">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="text-display font-extrabold tracking-display text-ink">
          {t('mealPlan.title')}
        </p>
        <div className="flex-1" />
        <div className="flex items-center rounded-xl bg-control p-0.75">
          <span className={STEP}>
            <ContextMenuIcon
              path="m15 18-6-6 6-6"
              size={18}
              strokeWidth={2.4}
            />
          </span>
          <div className="flex h-9 min-w-29 flex-col items-center justify-center rounded-badge bg-surface-raised shadow-sm">
            {start ? (
              <span className="text-meta font-bold leading-tight text-ink">
                {formatWeekRange(start, locale)}
              </span>
            ) : (
              <SkeletonText
                className="text-meta font-bold leading-tight"
                width="w-16"
              />
            )}
            <span className="min-h-3.25 text-label leading-tight text-ink-tertiary">
              {labelKey ? t(labelKey) : ''}
            </span>
          </div>
          <span className={STEP}>
            <ContextMenuIcon path="m9 18 6-6-6-6" size={18} strokeWidth={2.4} />
          </span>
        </div>
        <span className={`${BUTTON_FACE} gap-2 px-3.5 text-sm font-bold`}>
          <ContextMenuIcon path={ICON_CART} size={18} />
          <span className="hidden xl:inline">
            {t('mealPlan.addWeekToList')}
          </span>
        </span>
        <span className={`${BUTTON_FACE} w-10.5 justify-center`}>
          <ContextMenuIcon path={ICON_PRINT} size={19} />
        </span>
        <span className={`${BUTTON_FACE} w-10.5 justify-center`}>
          <ContextMenuIcon path={ICON_MORE} size={19} />
        </span>
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="min-w-0 flex-1 overflow-y-auto rounded-t-card bg-surface-raised lg:min-h-0">
          <WeekListSkeleton
            start={start}
            firstOffset={offset}
            locale={locale}
            today={todayIso}
          />
        </div>
        <div className="hidden w-100 shrink-0 flex-col overflow-hidden rounded-t-card bg-surface-raised lg:flex">
          <div className="h-full overflow-y-auto overscroll-contain p-5">
            <InsightsPanelSkeleton />
          </div>
        </div>
      </div>
    </div>
  )
}

export default MealPlanPageSkeleton
