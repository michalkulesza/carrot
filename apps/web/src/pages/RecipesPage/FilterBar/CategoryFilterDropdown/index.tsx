import { useMemo } from 'react'
import { ChevronDown } from 'react-feather'
import { useTranslation } from 'react-i18next'
import {
  GROUP_SLUGS,
  groupLabel,
  taxonomyLabel,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import ContextMenu from '../../../../components/ContextMenu'
import type { ContextMenuEntry } from '../../../../components/ContextMenu/types'
import { useMenuTrigger } from '../../../../components/ContextMenu/useMenuTrigger'

interface CategoryFilterDropdownProps {
  group: TaxonomyGroup
  selected: readonly string[]
  onToggle: (group: TaxonomyGroup, slug: string) => void
}

const MIN_MENU_WIDTH = 192

const CategoryFilterDropdown = ({
  group,
  selected,
  onToggle,
}: CategoryFilterDropdownProps) => {
  const { t } = useTranslation()
  const { anchor, isOpen: open, close, triggerProps } = useMenuTrigger()

  const isActive = selected.length > 0
  const firstSelected = selected[0]
  const value =
    isActive && firstSelected !== undefined
      ? selected.length > 1
        ? `${taxonomyLabel(t, group, firstSelected)} +${selected.length - 1}`
        : taxonomyLabel(t, group, firstSelected)
      : null
  const categoryName = groupLabel(t, group)

  // Multi-select: rows stay open so several values can be ticked in one go.
  const items = useMemo<ContextMenuEntry[]>(
    () =>
      GROUP_SLUGS[group].map((slug) => ({
        id: slug,
        label: taxonomyLabel(t, group, slug),
        checked: selected.includes(slug),
        selection: 'checkbox',
        keepOpen: true,
        onSelect: () => onToggle(group, slug),
      })),
    [group, selected, onToggle, t]
  )

  const buttonClass = isActive
    ? 'border-action'
    : 'border-line hover:border-line-strong'

  return (
    <div className="relative min-w-0 md:flex-none">
      <button
        type="button"
        {...triggerProps}
        className={`flex w-full min-w-0 cursor-pointer items-center justify-between gap-1 rounded-field border bg-surface-raised px-2 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none md:justify-start md:gap-2 md:px-3 md:py-2 md:text-sm ${buttonClass}`}
      >
        <span className="hidden text-ink-tertiary md:inline">
          {categoryName}
        </span>
        {value ? (
          <span className="truncate text-action-ink">{value}</span>
        ) : (
          <>
            <span className="truncate md:hidden">{categoryName}</span>
            <span className="hidden md:inline">{t('recipes.filterAny')}</span>
          </>
        )}
        <ChevronDown
          size={14}
          className={`shrink-0 text-ink-tertiary transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden={true}
        />
      </button>
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={categoryName}
          width={Math.max(
            Math.round(anchor.right - anchor.left),
            MIN_MENU_WIDTH
          )}
          placement="below-start"
          onClose={close}
        />
      )}
    </div>
  )
}

export default CategoryFilterDropdown
