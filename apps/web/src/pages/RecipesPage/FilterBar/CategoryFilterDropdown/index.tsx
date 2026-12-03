import { AnimatePresence } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'react-feather'
import { useTranslation } from 'react-i18next'
import {
  GROUP_SLUGS,
  groupLabel,
  taxonomyLabel,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import PopupSurface from '../../../../components/PopupSurface'

interface CategoryFilterDropdownProps {
  group: TaxonomyGroup
  selected: readonly string[]
  onToggle: (group: TaxonomyGroup, slug: string) => void
}

const CategoryFilterDropdown = ({
  group,
  selected,
  onToggle,
}: CategoryFilterDropdownProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)

    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  const isActive = selected.length > 0
  const value = isActive
    ? selected.length > 1
      ? `${taxonomyLabel(t, group, selected[0])} +${selected.length - 1}`
      : taxonomyLabel(t, group, selected[0])
    : null
  const categoryName = groupLabel(t, group)

  const buttonClass = isActive
    ? 'border-action'
    : 'border-line hover:border-line-strong'

  return (
    <div className="relative min-w-0 md:flex-none" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-expanded={open}
        className={`flex w-full min-w-0 items-center justify-between gap-1 rounded-[10px] border bg-surface-raised px-2 py-1.5 text-xs font-bold transition-colors md:justify-start md:gap-2 md:px-3 md:py-2 md:text-sm ${buttonClass}`}
      >
        <span className="hidden text-ink-tertiary md:inline">
          {categoryName}
        </span>
        {value ? (
          <span className="truncate text-carbs-ink">{value}</span>
        ) : (
          <>
            <span className="truncate md:hidden">{categoryName}</span>
            <span className="hidden md:inline">{t('recipes.filterAny')}</span>
          </>
        )}
        <ChevronDown
          size={14}
          className="shrink-0 text-ink-tertiary"
          aria-hidden={true}
        />
      </button>
      <AnimatePresence>
        {open && (
          <PopupSurface className="absolute left-0 top-full mt-1 z-50 w-48 max-h-56 overflow-y-auto overflow-hidden bg-surface-raised border border-line rounded-xl shadow-xl ">
            {GROUP_SLUGS[group].map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => onToggle(group, slug)}
                aria-pressed={selected.includes(slug)}
                className="flex items-center justify-between w-full px-3 py-2 text-sm font-semibold text-ink-body text-left transition-colors hover:bg-surface-card"
              >
                {taxonomyLabel(t, group, slug)}
                {selected.includes(slug) && (
                  <span className="text-action-ink">✓</span>
                )}
              </button>
            ))}
          </PopupSurface>
        )}
      </AnimatePresence>
    </div>
  )
}

export default CategoryFilterDropdown
