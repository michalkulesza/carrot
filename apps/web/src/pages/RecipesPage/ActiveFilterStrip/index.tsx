import { X } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { BrowseFilterState } from '@carrot/shared/taxonomy'
import {
  chipFilterEntries,
  filterGroupLabel,
  filterValueLabel,
} from '../helpers'

interface ActiveFilterStripProps {
  filters: BrowseFilterState
  shownCount: number
  totalCount: number
  onRemove: (group: string, value: string) => void
  onClearAll: () => void
}

const ActiveFilterStrip = ({
  filters,
  shownCount,
  totalCount,
  onRemove,
  onClearAll,
}: ActiveFilterStripProps) => {
  const { t } = useTranslation()
  const entries = chipFilterEntries(filters)

  return (
    <div className="hidden shrink-0 flex-wrap items-center gap-2 px-6 pb-3 md:flex">
      {entries.map((entry) => {
        const label = t('recipes.filterChip', {
          group: filterGroupLabel(t, entry),
          value: filterValueLabel(t, entry),
        })

        return (
          <button
            key={`${entry.group}:${entry.value}`}
            type="button"
            onClick={() => onRemove(entry.group, entry.value)}
            aria-label={t('browse.removeFilter', { label })}
            className="flex h-8 items-center gap-1.5 rounded-full bg-action-tint pl-3 pr-2.5 text-sm font-semibold text-action-tint-ink cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {label}
            <X size={13} strokeWidth={3} aria-hidden={true} />
          </button>
        )
      })}
      <span
        className="ml-1 text-sm font-semibold text-ink-tertiary"
        aria-live="polite"
      >
        {t('recipes.shownOfTotal', { shown: shownCount, total: totalCount })}
      </span>
      <button
        type="button"
        onClick={onClearAll}
        className="rounded-full px-2 py-1 text-sm font-bold text-action-ink cursor-pointer transition-colors motion-reduce:transition-none hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        {t('recipes.clearAll')}
      </button>
    </div>
  )
}

export default ActiveFilterStrip
