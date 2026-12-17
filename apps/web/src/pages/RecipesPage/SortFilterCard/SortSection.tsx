import { useId, useRef, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp } from 'react-feather'
import { useTranslation } from 'react-i18next'
import {
  SORT_KEYS,
  type SortDirection,
  type SortKey,
} from '@carrot/shared/taxonomy'
import SectionHeading from './SectionHeading'

interface SortSectionProps {
  sort: SortKey
  direction: SortDirection
  onSort: (sort: SortKey) => void
}

const SortSection = ({ sort, direction, onSort }: SortSectionProps) => {
  const { t } = useTranslation()
  const headingId = useId()
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])
  const DirectionIcon = direction === 'asc' ? ArrowUp : ArrowDown

  // Radio group keys, as in SegmentedControl: arrows move the choice and focus together.
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = ['ArrowDown', 'ArrowRight'].includes(event.key)
      ? 1
      : ['ArrowUp', 'ArrowLeft'].includes(event.key)
        ? -1
        : 0
    if (step === 0) return

    event.preventDefault()
    const current = SORT_KEYS.indexOf(sort)
    const next = (current + step + SORT_KEYS.length) % SORT_KEYS.length
    const nextKey = SORT_KEYS[next]
    if (nextKey) onSort(nextKey)
    buttonRefs.current[next]?.focus()
  }

  return (
    <section>
      <SectionHeading id={headingId}>
        {t('recipes.sortByHeading')}
      </SectionHeading>
      <div
        role="radiogroup"
        aria-labelledby={headingId}
        className="mt-2 flex flex-col gap-0.5"
      >
        {SORT_KEYS.map((key, index) => {
          const active = key === sort

          return (
            <button
              key={key}
              ref={(element) => {
                buttonRefs.current[index] = element
              }}
              type="button"
              role="radio"
              onKeyDown={handleKeyDown}
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onSort(key)}
              className={`flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-body cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
                active
                  ? 'bg-fill-strong font-semibold text-fill-strong-ink'
                  : 'text-ink-body hover:bg-overlay-hover'
              }`}
            >
              {t(`sort.${key}`)}
              {active && (
                <span className="flex items-center gap-1 text-xs font-semibold">
                  {t(
                    direction === 'asc'
                      ? 'recipes.sortAscending'
                      : 'recipes.sortDescending'
                  )}
                  <DirectionIcon size={14} aria-hidden={true} />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default SortSection
