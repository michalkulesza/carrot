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
  const DirectionIcon = direction === 'asc' ? ArrowUp : ArrowDown

  return (
    <section>
      <SectionHeading>{t('recipes.sortByHeading')}</SectionHeading>
      <ul className="mt-2 flex flex-col gap-0.5">
        {SORT_KEYS.map((key) => {
          const active = key === sort

          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSort(key)}
                className={`flex h-10 w-full items-center justify-between rounded-[12px] px-3 text-left text-[15px] cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
                  active
                    ? 'bg-fill-strong font-semibold text-fill-strong-ink'
                    : 'text-ink-body hover:bg-search-row-active'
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
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default SortSection
