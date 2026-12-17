import { useTranslation } from 'react-i18next'
import type { ShoppingCategory } from '@carrot/shared/types'
import { FOCUS_RING } from '../../../../utils/focusRing'
import ProgressRing from '../../ProgressRing'
import {
  LONG_PRESS_TARGET_CLASS,
  type LongPressHandlers,
} from '../../../../hooks/useLongPress'

interface AisleHeaderProps {
  category: ShoppingCategory
  done: number
  total: number
  isCollapsed: boolean
  onToggleCollapsed: () => void
  onContextMenu: (event: React.MouseEvent) => void
  /** Touch long-press opens the same menu where `contextmenu` never fires (iOS). */
  longPress: LongPressHandlers
}

const AisleHeader = ({
  category,
  done,
  total,
  isCollapsed,
  onToggleCollapsed,
  onContextMenu,
  longPress,
}: AisleHeaderProps) => {
  const { t } = useTranslation()
  const isAllDone = total > 0 && done >= total
  const name = t(`shoppingList.categories.${category}`)
  const status = isAllDone
    ? t('shoppingList.aisleAllDone')
    : total === 0
      ? t('shoppingList.aisleEmpty')
      : t('shoppingList.aisleCount', { done, total })
  // The name begins with what is printed on the button ("Produce 1 of 3"), then says what the
  // count means.
  const label =
    total > 0 && !isAllDone
      ? `${name} ${t('shoppingList.progressInCart', { done, total })}`
      : `${name} ${status}`

  return (
    <h2>
      <button
        type="button"
        onClick={onToggleCollapsed}
        onContextMenu={onContextMenu}
        {...longPress}
        aria-expanded={!isCollapsed}
        aria-label={label}
        className={`${LONG_PRESS_TARGET_CLASS} flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface-card motion-reduce:transition-none ${FOCUS_RING}`}
      >
        <ProgressRing done={done} total={total} />
        <span className="min-w-0 flex-1 truncate text-subtitle font-bold text-ink">
          {name}
        </span>{' '}
        <span
          className={`text-meta ${
            isAllDone
              ? 'font-bold text-success-ink'
              : total === 0
                ? 'font-medium text-ink-tertiary'
                : 'font-semibold text-ink-secondary'
          }`}
        >
          {status}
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
    </h2>
  )
}

export default AisleHeader
