import { useRef } from 'react'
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
  const stripRef = useRef<HTMLDivElement>(null)

  // The clicked chip disappears, so focus would fall to <body>: move it to the next chip, else
  // the previous one, else the button that opens the filters.
  const removeAndKeepFocus = (index: number) => {
    const neighbour = entries[index + 1] ?? entries[index - 1]
    const entry = entries[index]
    if (!entry) return

    onRemove(entry.group, entry.value)
    requestAnimationFrame(() => {
      const chip = neighbour
        ? stripRef.current?.querySelector<HTMLElement>(
            `[data-filter-chip="${CSS.escape(`${neighbour.group}:${neighbour.value}`)}"]`
          )
        : null
      ;(
        chip ??
        document.querySelector<HTMLElement>('[data-sort-filter-trigger]')
      )?.focus({ preventScroll: true })
    })
  }

  const clearAllAndKeepFocus = () => {
    onClearAll()
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('[data-sort-filter-trigger]')
        ?.focus({ preventScroll: true })
    )
  }

  return (
    <div
      ref={stripRef}
      className="hidden shrink-0 flex-wrap items-center gap-2 px-6 pb-3 md:flex"
    >
      {entries.map((entry, index) => {
        const label = t('recipes.filterChip', {
          group: filterGroupLabel(t, entry),
          value: filterValueLabel(t, entry),
        })

        return (
          <button
            key={`${entry.group}:${entry.value}`}
            type="button"
            data-filter-chip={`${entry.group}:${entry.value}`}
            onClick={() => removeAndKeepFocus(index)}
            aria-label={t('browse.removeFilter', { label })}
            className="flex h-8 items-center gap-1.5 rounded-full bg-action-tint pl-3 pr-2.5 text-sm font-semibold text-action-tint-ink cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {label}
            <X size={13} strokeWidth={3} aria-hidden={true} />
          </button>
        )
      })}
      <span className="ml-1 text-sm font-semibold text-ink-tertiary">
        {t('recipes.shownOfTotal', { shown: shownCount, total: totalCount })}
      </span>
      <button
        type="button"
        onClick={clearAllAndKeepFocus}
        className="rounded-full px-2 py-1 text-sm font-bold text-action-ink cursor-pointer transition-colors motion-reduce:transition-none hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        {t('recipes.clearAll')}
      </button>
    </div>
  )
}

export default ActiveFilterStrip
