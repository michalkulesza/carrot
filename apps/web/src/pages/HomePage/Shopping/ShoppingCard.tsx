import { useId, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ShoppingBag } from 'react-feather'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'
import SectionError from '../SectionError'
import SectionHeader from '../SectionHeader'
import SeeAllLink from '../SeeAllLink'
import { isWeekShopped, pickShoppingHint } from '../helpers'
import { CARD } from '../styles'
import type { HomeWeek } from '../useHomeWeek'
import ShoppingCardSkeleton from './ShoppingCardSkeleton'
import ShoppingHint from './ShoppingHint'

const SHOPPING_LIST_KEY = ['shopping-list'] as const

interface ShoppingCardProps {
  week: HomeWeek
  locale: string
}

const ShoppingCard = ({ week, locale }: ShoppingCardProps) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const { items, isLoading, error } = useShoppingList()
  const { dates, entriesByDate, todayIso } = week
  const headingId = useId()

  const wrap = (body: ReactNode) => (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-1 flex-col gap-3"
    >
      <SectionHeader id={headingId} title={t('nav.shopping')} />
      {body}
    </section>
  )

  if (isLoading)
    return wrap(
      <SkeletonRegion className="flex flex-1 flex-col">
        <ShoppingCardSkeleton />
      </SkeletonRegion>
    )
  if (error && items.length === 0)
    return wrap(
      <SectionError
        onRetry={() =>
          void qc.invalidateQueries({ queryKey: SHOPPING_LIST_KEY })
        }
      />
    )

  const total = items.length
  const done = items.filter((item) => item.completed).length
  const hint = week.isLoading
    ? null
    : pickShoppingHint(dates, entriesByDate, todayIso)
  const allSet =
    !week.isLoading && isWeekShopped(dates, entriesByDate, todayIso)
  const summary =
    total === 0
      ? t('webHome.shopping.empty')
      : t('shoppingList.progressInCart', { done, total })

  return wrap(
    <div className={`flex flex-1 flex-col gap-3 p-4 ${CARD}`}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-action-tint text-action-tint-ink"
        >
          <ShoppingBag size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-body font-bold text-ink">
            {t('webHome.shopping.title')}
          </h3>
          <p className="truncate text-xs text-ink-secondary" title={summary}>
            {summary}
          </p>
        </div>
        <SeeAllLink to="/shopping" />
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={summary}
        className="h-1.5 overflow-hidden rounded-full bg-control"
      >
        <div
          className="h-full rounded-full bg-action transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: total ? `${(done / total) * 100}%` : '0%' }}
        />
      </div>
      {hint && <ShoppingHint entry={hint} locale={locale} />}
      {!hint && allSet && (
        <p className="text-xs text-ink-secondary">
          {t('webHome.shopping.allSet')}
        </p>
      )}
    </div>
  )
}

export default ShoppingCard
