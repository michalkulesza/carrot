import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ShoppingCategory } from '@carrot/shared/types'
import { AISLE_STYLES } from '../aisles'
import ContextMenu from '../../../components/ContextMenu'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'
import { useMenuTrigger } from '../../../components/ContextMenu/useMenuTrigger'

interface CategoryChipProps {
  category: ShoppingCategory
  categories: ShoppingCategory[]
  onPick: (category: ShoppingCategory) => void
}

const CategoryChip = ({ category, categories, onPick }: CategoryChipProps) => {
  const { t } = useTranslation()
  const { anchor, isOpen: open, close, triggerProps } = useMenuTrigger()
  const style = AISLE_STYLES[category]

  const items = useMemo<ContextMenuEntry[]>(
    () =>
      categories.map((option) => ({
        id: option,
        label: t(`shoppingList.categories.${option}`),
        icon: (
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: AISLE_STYLES[option].dot }}
          />
        ),
        checked: option === category,
        onSelect: () => onPick(option),
      })),
    [categories, category, onPick, t]
  )

  return (
    <>
      <button
        type="button"
        {...triggerProps}
        aria-label={t('shoppingList.category')}
        className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.25 py-1 text-xs font-extrabold transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
        style={{ background: style.bg, color: style.fg }}
      >
        <span aria-hidden="true">→ </span>
        {t(`shoppingList.categories.${category}`)}
        <svg
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden="true"
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={t('shoppingList.category')}
          onClose={close}
        />
      )}
    </>
  )
}

export default CategoryChip
