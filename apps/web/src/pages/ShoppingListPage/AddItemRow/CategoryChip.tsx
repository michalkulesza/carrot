import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ShoppingCategory } from '@carrot/shared/types'
import { AISLE_STYLES } from '../aisles'
import ContextMenu, {
  CONTEXT_MENU_TRIGGER_ATTRIBUTE,
} from '../../../components/ContextMenu'
import { toAnchor } from '../../../components/ContextMenu/helpers'
import type {
  ContextMenuAnchor,
  ContextMenuEntry,
} from '../../../components/ContextMenu/types'

interface CategoryChipProps {
  category: ShoppingCategory
  categories: ShoppingCategory[]
  onPick: (category: ShoppingCategory) => void
}

const CategoryChip = ({ category, categories, onPick }: CategoryChipProps) => {
  const { t } = useTranslation()
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)
  const open = anchor !== null
  const style = AISLE_STYLES[category]
  const close = useCallback(() => setAnchor(null), [])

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

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    const next = toAnchor(event.currentTarget.getBoundingClientRect())
    setAnchor((current) => (current ? null : next))
  }

  return (
    <>
      <button
        type="button"
        {...{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('shoppingList.category')}
        onClick={handleToggle}
        className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-[9px] py-1 text-xs font-extrabold transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
        style={{ background: style.bg, color: style.fg }}
      >
        → {t(`shoppingList.categories.${category}`)}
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
