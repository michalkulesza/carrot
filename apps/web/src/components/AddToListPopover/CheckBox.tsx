import ContextMenuIcon from '../ContextMenu/ContextMenuIcon'

interface CheckBoxProps {
  checked: boolean
  /** Some but not all selected: draws a dash instead of a tick. */
  mixed?: boolean
}

/** The 20px square from the design: action-filled with a check, outlined when off. Visual only. */
const CheckBox = ({ checked, mixed = false }: CheckBoxProps) => (
  <span
    aria-hidden="true"
    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.6px] transition-colors motion-reduce:transition-none ${
      checked
        ? 'border-action bg-action text-action-foreground'
        : 'border-ink-placeholder bg-surface-overlay'
    }`}
  >
    {checked && (
      <ContextMenuIcon
        path={mixed ? 'M6 12h12' : 'M5 12.5l4.5 4.5L19 7'}
        size={14}
        strokeWidth={3}
      />
    )}
  </span>
)

export default CheckBox
