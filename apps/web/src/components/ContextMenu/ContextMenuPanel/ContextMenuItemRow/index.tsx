import { useCallback } from 'react'
import ContextMenuIcon from '../../ContextMenuIcon'
import type { ContextMenuAction } from '../../types'

interface ContextMenuItemRowProps {
  action: ContextMenuAction
  /** Its submenu is open: keeps the hover fill. */
  expanded: boolean
  onActivate: (action: ContextMenuAction, row: HTMLElement) => void
  onHover: (action: ContextMenuAction, row: HTMLElement) => void
}

const CHECK_PATH = 'M5 12.5l4.5 4.5L19 7.5'
const CHEVRON_PATH = 'M9 6l6 6-6 6'

const ROW_CLASS =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-badge px-2.5 text-left text-sm font-medium transition-colors motion-reduce:transition-none hover:bg-overlay-hover focus-visible:bg-overlay-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent'

const SPINNER_CLASS =
  'size-3.5 shrink-0 animate-spin rounded-full border-2 border-ink-secondary border-t-transparent motion-reduce:animate-none'

const ContextMenuItemRow = ({
  action,
  expanded,
  onActivate,
  onHover,
}: ContextMenuItemRowProps) => {
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) =>
      onActivate(action, e.currentTarget),
    [action, onActivate]
  )
  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) =>
      onHover(action, e.currentTarget),
    [action, onHover]
  )

  const hasSubmenu = !!action.items
  const isCheckable = action.checked !== undefined
  const role = !isCheckable
    ? 'menuitem'
    : action.selection === 'checkbox'
      ? 'menuitemcheckbox'
      : 'menuitemradio'
  const rich = !!action.subtitle || !!action.icon
  const tone = action.destructive ? 'text-menu-danger' : 'text-menu-ink'
  const iconTone = action.destructive
    ? 'text-menu-danger'
    : 'text-ink-secondary'

  const content = (
    <>
      {action.icon ? (
        <span className="flex shrink-0 items-center">{action.icon}</span>
      ) : (
        action.iconPath && (
          <ContextMenuIcon path={action.iconPath} className={iconTone} />
        )
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span
          className={`truncate ${action.icon ? 'font-semibold' : 'font-medium'}`}
        >
          {action.label}
        </span>
        {action.subtitle && (
          <span className="truncate text-xs font-normal text-ink-secondary">
            {action.subtitle}
          </span>
        )}
      </span>
      {action.trailing && (
        <span className="shrink-0 text-meta text-ink-secondary">
          {action.trailing}
        </span>
      )}
      {action.loading && <span aria-hidden="true" className={SPINNER_CLASS} />}
      {action.checked && !action.loading && (
        <ContextMenuIcon
          path={CHECK_PATH}
          size={15}
          strokeWidth={2.6}
          className="text-action"
        />
      )}
      {hasSubmenu && (
        <ContextMenuIcon
          path={CHEVRON_PATH}
          size={13}
          strokeWidth={2.4}
          className="text-ink-secondary"
        />
      )}
    </>
  )

  if (action.inert) {
    return (
      <div
        data-item-id={action.id}
        className={`flex items-center gap-2.5 rounded-badge px-2.5 py-1.75 text-sm ${tone}`}
      >
        {content}
      </div>
    )
  }

  return (
    <button
      type="button"
      role={role}
      aria-checked={isCheckable ? action.checked : undefined}
      data-item-id={action.id}
      data-checked={action.checked ? '' : undefined}
      disabled={action.disabled}
      aria-haspopup={hasSubmenu ? 'menu' : undefined}
      aria-expanded={hasSubmenu ? expanded : undefined}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      className={`${ROW_CLASS} ${rich ? 'py-1.75' : 'py-2'} ${tone} ${expanded ? 'bg-overlay-hover' : ''}`}
    >
      {content}
    </button>
  )
}

export default ContextMenuItemRow
