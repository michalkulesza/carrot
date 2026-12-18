import { useCallback, useRef } from 'react'
import { Calendar } from 'react-feather'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { analytics } from '@carrot/shared/analytics'
import { useNextMealPlanEntry } from '@carrot/shared/hooks/useNextMealPlanEntry'
import { formatNextMealDate } from '@carrot/shared/utils/dateUtils'
import NetworkImage from './NetworkImage'
import NextMealCardSkeleton from './NextMealCardSkeleton'
import SkeletonRegion from './Skeleton/SkeletonRegion'
import NextMealCardLabel from './NextMealCardLabel'
import { proxyUrl } from '../utils/imageUtils'
import { useRouteNavigation } from '../routing/useRouteNavigation'
import { FOCUS_RING } from '../utils/focusRing'

const REPEAT_GUARD_MS = 1000

interface NextMealCardProps {
  compact?: boolean
  className?: string
}

interface TonightPhotoProps {
  src: string | null
  className: string
}

const TonightPhoto = ({ src, className }: TonightPhotoProps) =>
  src ? (
    <NetworkImage src={src} size="card" alt="" className={className} />
  ) : (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center bg-tonight-ink/10 text-tonight-muted ${className}`}
    >
      <Calendar size={24} />
    </span>
  )

const NextMealCard = ({
  compact = false,
  className = '',
}: NextMealCardProps) => {
  const navigate = useNavigate()
  const { openRecipe } = useRouteNavigation()
  const { t, i18n } = useTranslation()
  const { entry, todayIso, isLoading, error } = useNextMealPlanEntry()
  const lastStartedAt = useRef(0)
  const lastOpenedAt = useRef(0)

  const recipe = entry?.recipe ?? null
  const recipeId = recipe?.id ?? null
  const startCooking = useCallback(() => {
    const now = Date.now()
    if (now - lastStartedAt.current < REPEAT_GUARD_MS) return
    lastStartedAt.current = now

    if (!recipeId) {
      navigate('/plan')

      return
    }

    analytics.track('tonight_cook_started', {})
    openRecipe(recipeId, { cook: true })
  }, [navigate, openRecipe, recipeId])

  const openDetails = useCallback(() => {
    if (!recipeId) return
    const now = Date.now()
    if (now - lastOpenedAt.current < REPEAT_GUARD_MS) return
    lastOpenedAt.current = now
    openRecipe(recipeId)
  }, [openRecipe, recipeId])

  if (isLoading) {
    return (
      <SkeletonRegion className={className}>
        <NextMealCardSkeleton compact={compact} />
      </SkeletonRegion>
    )
  }

  if (error || !entry) return null

  const title = recipe?.title ?? entry.text ?? ''
  const photoSrc = recipe ? proxyUrl(recipe.thumbnail_url) : null
  const isTonight = entry.date === todayIso
  const kicker = isTonight
    ? t('tonight.kicker')
    : formatNextMealDate(
        entry.date,
        todayIso,
        i18n.language,
        t('nextMeal.today'),
        t('nextMeal.tomorrow')
      )

  if (compact) {
    return (
      <button
        type="button"
        onClick={recipeId ? openDetails : startCooking}
        title={`${kicker}: ${title}`}
        aria-label={`${kicker}: ${title}`}
        className={`mx-auto block h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-tonight cursor-pointer transition-[filter] motion-reduce:transition-none hover:brightness-110 ${FOCUS_RING} ${className}`}
      >
        <TonightPhoto src={photoSrc} className="h-11 w-11" />
      </button>
    )
  }

  return (
    <div
      className={`flex flex-col gap-2.5 rounded-2xl bg-tonight p-3 text-tonight-ink shadow-sidebar-card ${className}`}
    >
      <NextMealCardLabel>{kicker}</NextMealCardLabel>
      {recipeId ? (
        <button
          type="button"
          onClick={openDetails}
          aria-label={title}
          className={`group flex cursor-pointer flex-col gap-2.5 rounded-xl text-left ${FOCUS_RING}`}
        >
          <TonightPhoto
            src={photoSrc}
            className="h-27.5 w-full rounded-xl transition-[filter] motion-reduce:transition-none group-hover:brightness-110"
          />
          <span className="line-clamp-2 text-body font-extrabold leading-tight decoration-2 underline-offset-2 group-hover:underline">
            {title}
          </span>
        </button>
      ) : (
        <>
          <TonightPhoto src={photoSrc} className="h-27.5 w-full rounded-xl" />
          <span className="line-clamp-2 text-body font-extrabold leading-tight">
            {title}
          </span>
        </>
      )}
      <button
        type="button"
        onClick={startCooking}
        className={`min-h-9 w-full rounded-xl bg-action px-3 text-sm font-bold text-action-foreground cursor-pointer transition-colors motion-reduce:transition-none hover:bg-action-hover ${FOCUS_RING}`}
      >
        {recipe ? t('tonight.startCooking') : t('nextMeal.openPlan')}
      </button>
    </div>
  )
}

export default NextMealCard
