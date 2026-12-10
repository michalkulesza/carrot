import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { ADD_TO_LIST_TRIGGER_ATTRIBUTE } from '../../components/AddToListPopover/usePopoverBehavior'
import { toAnchor } from '../../components/ContextMenu/helpers'
import ContextMenuIcon from '../../components/ContextMenu/ContextMenuIcon'
import type { ContextMenuAnchor } from '../../components/ContextMenu/types'

interface EntryListButtonProps {
  entry: MealPlanEntry
  onOpen: (entry: MealPlanEntry, anchor: ContextMenuAnchor) => void
  className?: string
}

/** Cart button on a planned recipe that opens the "Add to shopping list" popover next to the dish. */
const EntryListButton = ({
  entry,
  onOpen,
  className = '',
}: EntryListButtonProps) => {
  const { t } = useTranslation()

  const open = (target: HTMLElement) =>
    onOpen(entry, toAnchor(target.getBoundingClientRect()))
  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation()
    open(e.currentTarget)
  }
  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    e.stopPropagation()
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    open(e.currentTarget)
  }

  return (
    // A span, not a button: on the desktop calendar it sits inside the day cell's own button.
    <span
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-label={t('addToList.title')}
      aria-haspopup="dialog"
      {...{ [ADD_TO_LIST_TRIGGER_ATTRIBUTE]: '' }}
      className={`flex shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-control hover:text-action-ink focus-visible:outline-2 focus-visible:outline-action motion-reduce:transition-none ${className}`}
    >
      <ContextMenuIcon
        path="M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01"
        size={16}
      />
    </span>
  )
}

export default EntryListButton
