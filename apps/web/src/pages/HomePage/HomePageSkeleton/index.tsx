import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { parseISODateLocal } from '@carrot/shared/utils/dateUtils'
import { useTodayIso } from '@carrot/shared/hooks/useTodayIso'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import SparkleIcon from '../../RecipesPage/RecipeSearch/SparkleIcon'
import { useCachedWeekStartDay } from '../../MealPlanPage/useCachedWeekStartDay'
import { homeWeek } from '../helpers'
import { isApplePlatform, SHORTCUT_BADGE } from '../searchShortcut'
import IdeasSkeleton from '../Ideas/IdeasSkeleton'
import ShoppingCardSkeleton from '../Shopping/ShoppingCardSkeleton'
import { WEEK_SCROLLER } from '../Week/dayTileStyles'
import WeekTilesSkeleton from '../Week/WeekTilesSkeleton'
import TonightSkeleton from '../Tonight/TonightSkeleton'

const DEFAULT_WEEK_START = 1

interface SectionProps {
  title: string
  aside?: ReactNode
  children: ReactNode
}

/** A section with a real title (as plain text, never a heading) over placeholder content. */
const Section = ({ title, aside, children }: SectionProps) => (
  <div className="flex min-w-0 flex-1 flex-col gap-3">
    <div className="flex min-h-7 min-w-0 items-baseline justify-between gap-3">
      <p className="line-clamp-2 min-w-0 break-words text-subtitle font-bold text-ink">
        {title}
      </p>
      {aside}
    </div>
    {children}
  </div>
)

/** The whole Home page while the session or the household loads. Decorative: the caller announces it. */
const HomePageSkeleton = () => {
  const { t, i18n } = useTranslation()
  const todayIso = useTodayIso()
  const weekStartDay = useCachedWeekStartDay(DEFAULT_WEEK_START)
  const dates =
    weekStartDay === null ? null : homeWeek(todayIso, weekStartDay).dates
  const [apple] = useState(isApplePlatform)
  const date = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(parseISODateLocal(todayIso))

  return (
    <div className="mx-auto flex max-w-page flex-col gap-4 px-4.5 pb-10 pt-6 text-ink">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-meta text-ink-secondary">{date}</p>
        <SkeletonText
          className="text-display font-extrabold leading-tight tracking-display"
          width="w-64"
        />
      </div>
      <div className="flex h-12.5 items-center gap-3 rounded-panel bg-surface-raised px-4 shadow-search-field">
        <SparkleIcon className="size-5 shrink-0 text-action-ink" />
        <span className="min-w-0 flex-1 truncate text-input text-ink-tertiary md:text-body">
          {t('webHome.search.placeholder')}
        </span>
        <kbd aria-hidden="true" className={SHORTCUT_BADGE}>
          {apple ? '⌘K' : 'Ctrl K'}
        </kbd>
      </div>
      <TonightSkeleton />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
        <div className="flex min-w-0 flex-col lg:flex-[1.6]">
          <Section
            title={t('mealPlan.thisWeek')}
            aside={
              <span className="inline-flex min-h-6 shrink-0 items-center px-1 text-meta font-semibold text-action-ink">
                {t('home.seeAll')}
              </span>
            }
          >
            <div className={WEEK_SCROLLER}>
              <WeekTilesSkeleton
                dates={dates}
                todayIso={todayIso}
                locale={i18n.language}
              />
            </div>
          </Section>
        </div>
        <div className="flex min-w-0 flex-col lg:flex-1">
          <Section title={t('nav.shopping')}>
            <ShoppingCardSkeleton />
          </Section>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <IdeasSkeleton />
      </div>
    </div>
  )
}

export default HomePageSkeleton
