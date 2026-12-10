import { useTranslation } from 'react-i18next'
import { analytics, type AnalyticsFilterGroup } from '@carrot/shared/analytics'
import SparkleIcon from './RecipeSearch/SparkleIcon'

interface NoMatchingRecipesEmptyStateProps {
  activeFilterCount: number
  lastFilter: { group: string; value: string; label: string } | null
  onRemoveLast: () => void
  onAskAi: () => void
  /** Recipes left once lastFilter is removed; reported on the removal event. */
  resultCountAfterRemove?: number
}

const BUTTON_CLASS =
  'flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[13px] px-4 text-[14px] font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong'

const NoMatchingRecipesEmptyState = ({
  activeFilterCount = 0,
  lastFilter = null,
  onRemoveLast,
  onAskAi,
  resultCountAfterRemove,
}: NoMatchingRecipesEmptyStateProps) => {
  const { t } = useTranslation()

  const handleRemoveLast = () => {
    if (lastFilter) {
      analytics.track('browse_suggested_filter_removed', {
        filter_group: lastFilter.group as AnalyticsFilterGroup,
        filter_value: lastFilter.value,
        ...(resultCountAfterRemove !== undefined && {
          result_count: resultCountAfterRemove,
        }),
      })
    }
    onRemoveLast?.()
  }
  const handleAskAi = () => {
    analytics.track('browse_ai_asked_from_empty_state', {
      active_filter_count: activeFilterCount,
    })
    onAskAi?.()
  }

  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 text-center gap-5">
      <h2 className="text-xl font-bold text-ink">
        {t('recipes.noMatch.title', { count: activeFilterCount })}
      </h2>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {lastFilter && (
          <button
            type="button"
            onClick={handleRemoveLast}
            className={`${BUTTON_CLASS} bg-control text-ink hover:bg-control-hover`}
          >
            {t('recipes.noMatch.removeFilter', { filter: lastFilter.label })}
          </button>
        )}
        <button
          type="button"
          onClick={handleAskAi}
          className={`${BUTTON_CLASS} bg-fill-strong text-fill-strong-ink hover:opacity-90`}
        >
          <SparkleIcon className="w-[13px] h-[13px]" />
          {t('recipes.noMatch.askAi')}
        </button>
      </div>
    </div>
  )
}

export default NoMatchingRecipesEmptyState
