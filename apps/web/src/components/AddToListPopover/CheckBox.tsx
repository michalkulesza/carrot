import ContextMenuIcon from '../ContextMenu/ContextMenuIcon'

interface CheckBoxProps {
  checked: boolean
}

/** The 20px square from the design: action-filled with a check, outlined when off. Visual only. */
const CheckBox = ({ checked }: CheckBoxProps) => (
  <span
    aria-hidden="true"
    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.6px] transition-colors motion-reduce:transition-none ${
      checked
        ? 'border-action bg-action text-action-foreground'
        : 'border-ink-placeholder bg-surface-overlay'
    }`}
  >
    {checked && (
      <ContextMenuIcon path="M5 12.5l4.5 4.5L19 7" size={14} strokeWidth={3} />
    )}
  </span>
)

export default CheckBox
