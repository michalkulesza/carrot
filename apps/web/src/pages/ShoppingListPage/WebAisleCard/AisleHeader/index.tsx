import { useTranslation } from 'react-i18next'
import type { ShoppingCategory } from '@carrot/shared/types'
import ProgressRing from '../../ProgressRing'

interface AisleHeaderProps {
  category: ShoppingCategory
  done: number
  total: number
  isCollapsed: boolean
  onToggleCollapsed: () => void
  onContextMenu: (event: React.MouseEvent) => void
}

const AisleHeader = ({
  category,
  done,
  total,
  isCollapsed,
  onToggleCollapsed,
  onContextMenu,
}: AisleHeaderProps) => {
  const { t } = useTranslation()
  const isAllDone = total > 0 && done >= total
  const name = t(`shoppingList.categories.${category}`)

  return (
    <button
      type="button"
      onClick={onToggleCollapsed}
      onContextMenu={onContextMenu}
      aria-expanded={!isCollapsed}
      aria-label={t('shoppingList.aisleToggle', { aisle: name, done, total })}
      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-action motion-reduce:transition-none"
    >
      <ProgressRing done={done} total={total} />
      <span className="min-w-0 flex-1 truncate text-subtitle font-bold text-ink">
        {name}
      </span>
      <span
        className={`text-meta ${
          isAllDone
            ? 'font-bold text-success-ink'
            : total === 0
              ? 'font-medium text-ink-tertiary'
              : 'font-semibold text-ink-secondary'
        }`}
      >
        {isAllDone
          ? t('shoppingList.aisleAllDone')
          : total === 0
            ? t('shoppingList.aisleEmpty')
            : t('shoppingList.aisleCount', { done, total })}
      </span>
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`shrink-0 text-ink-tertiary transition-transform motion-reduce:transition-none ${
          isCollapsed ? '-rotate-90' : ''
        }`}
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
  )
}

export default AisleHeader
