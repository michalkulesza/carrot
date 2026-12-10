import { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../../../components/ContextMenu'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'

interface BulkBarButtonProps {
  label: string
  /** Full accessible name when the visible label is shortened. */
  ariaLabel?: string
  iconPath: string
  disabled: boolean
  destructive?: boolean
  /** Set when the button opens a menu: `true` while it is open, `false` while closed. */
  menuOpen?: boolean
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
}

const BUTTON_CLASS =
  'flex h-10 shrink-0 cursor-pointer items-center gap-[7px] rounded-xl px-3 text-sm font-semibold transition-colors motion-reduce:transition-none hover:bg-tonight-ink/10 focus-visible:bg-tonight-ink/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent'

const BulkBarButton = ({
  label,
  ariaLabel,
  iconPath,
  disabled,
  destructive = false,
  menuOpen,
  onClick,
}: BulkBarButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={ariaLabel}
    aria-haspopup={menuOpen === undefined ? undefined : 'menu'}
    aria-expanded={menuOpen}
    {...(menuOpen === undefined
      ? {}
      : { [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' })}
    title={ariaLabel}
    className={`${BUTTON_CLASS} ${destructive ? 'text-tonight-danger' : ''}`}
  >
    <ContextMenuIcon path={iconPath} />
    {label}
  </button>
)

export default BulkBarButton
