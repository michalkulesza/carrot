import { useTranslation } from 'react-i18next'
import {
  GROUP_SLUGS,
  groupLabel,
  taxonomyLabel,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import SectionHeading from './SectionHeading'

interface FilterGroupSectionProps {
  group: TaxonomyGroup
  selected: readonly string[]
  counts: Record<string, number>
  onToggle: (group: TaxonomyGroup, slug: string) => void
}

const OPTION_CLASS =
  'flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

const FilterGroupSection = ({
  group,
  selected,
  counts,
  onToggle,
}: FilterGroupSectionProps) => {
  const { t } = useTranslation()

  return (
    <section>
      <SectionHeading>{groupLabel(t, group)}</SectionHeading>
      <div className="mt-2 flex flex-wrap gap-2">
        {GROUP_SLUGS[group].map((slug) => {
          const isSelected = selected.includes(slug)
          const count = counts[slug] ?? 0
          const unavailable = count === 0 && !isSelected
          const stateClass = isSelected
            ? 'cursor-pointer bg-fill-strong text-fill-strong-ink'
            : unavailable
              ? 'cursor-default bg-control text-ink-placeholder opacity-60'
              : 'cursor-pointer bg-control text-ink-body hover:bg-control-hover'

          return (
            <button
              key={slug}
              type="button"
              aria-pressed={isSelected}
              disabled={unavailable}
              onClick={() => onToggle(group, slug)}
              className={`${OPTION_CLASS} ${stateClass}`}
            >
              {taxonomyLabel(t, group, slug)}
              <span className="text-xs font-bold opacity-70">{count}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default FilterGroupSection
