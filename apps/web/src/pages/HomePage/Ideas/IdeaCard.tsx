import { useTranslation } from 'react-i18next'
import { Plus } from 'react-feather'
import { taxonomyLabel } from '@carrot/shared/taxonomy'
import type { RecipeOut } from '@carrot/shared/types'
import NetworkImage from '../../../components/NetworkImage'
import { formatCookingTime } from '../../../utils/formatCookingTime'
import { proxyUrl } from '../../../utils/imageUtils'
import { ideaReason } from '../helpers'
import { CARD, FOCUS_RING, HOVER_TRANSITION } from '../styles'

interface IdeaCardProps {
  recipe: RecipeOut
  cooks: number
  /** Long weekday of the free day, e.g. "Sunday". */
  dayName: string
  planDisabled: boolean
  onOpen: (recipe: RecipeOut) => void
  onPlan: (recipe: RecipeOut) => void
}

const IdeaCard = ({
  recipe,
  cooks,
  dayName,
  planDisabled,
  onOpen,
  onPlan,
}: IdeaCardProps) => {
  const { t } = useTranslation()
  const reason = ideaReason(recipe, cooks)
  const diet = recipe.taxonomy?.diet?.[0]
  const reasonLabel =
    reason === 'favourite'
      ? t('webHome.ideas.favourite')
      : reason === 'unseen'
        ? t('webHome.ideas.notCooked')
        : diet
          ? taxonomyLabel(t, 'diet', diet)
          : null
  const sub = [
    recipe.total_time_minutes === null
      ? null
      : formatCookingTime(recipe.total_time_minutes, t),
    reasonLabel,
  ]
    .filter(Boolean)
    .join(' · ')
  const planLabel = t('webHome.ideas.plan', {
    title: recipe.title,
    day: dayName,
  })

  return (
    <li
      className={`group relative flex items-center ${CARD} hover:bg-row-hover ${HOVER_TRANSITION}`}
    >
      <button
        type="button"
        onClick={() => onOpen(recipe)}
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-card p-2 pr-14 text-left ${FOCUS_RING}`}
      >
        <NetworkImage
          src={proxyUrl(recipe.thumbnail_url)}
          size="thumb"
          alt=""
          className="size-13 shrink-0 rounded-thumb"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className="truncate text-sm font-bold text-ink"
            title={recipe.title}
          >
            {recipe.title}
          </span>
          {sub && (
            <span className="truncate text-xs text-ink-secondary" title={sub}>
              {sub}
            </span>
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          if (!planDisabled) onPlan(recipe)
        }}
        aria-disabled={planDisabled || undefined}
        aria-label={planLabel}
        title={planLabel}
        className={`absolute right-3 flex size-7.5 items-center justify-center rounded-full border border-line-strong bg-surface-raised text-ink hover:border-action hover:bg-action-tint hover:text-action-tint-ink aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:border-line-strong aria-disabled:hover:bg-surface-raised aria-disabled:hover:text-ink ${HOVER_TRANSITION} ${FOCUS_RING}`}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </li>
  )
}

export default IdeaCard
