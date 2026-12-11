import ContextMenuIcon from '../../components/ContextMenu/ContextMenuIcon'

interface HeaderIconButtonProps {
  iconPath: string
  label: string
  disabled?: boolean
  expanded?: boolean
  /** Extra attributes for popover / menu triggers (data-*). */
  triggerProps?: Record<string, string>
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void
}

/** 42px square white button with a 1px ring, as used in the meal plan header. */
const HeaderIconButton = ({
  iconPath,
  label,
  disabled = false,
  expanded,
  triggerProps,
  onClick,
}: HeaderIconButtonProps) => (
  <button
    type="button"
    disabled={disabled}
    aria-label={label}
    aria-expanded={expanded}
    aria-haspopup={expanded === undefined ? undefined : 'menu'}
    onClick={onClick}
    {...triggerProps}
    className="flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-[13px] bg-surface-raised text-ink ring-1 ring-inset ring-line transition-colors hover:bg-control focus-visible:outline-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-50 disabled:hover:bg-surface-raised motion-reduce:transition-none"
  >
    <ContextMenuIcon path={iconPath} size={19} />
  </button>
)

export default HeaderIconButton
