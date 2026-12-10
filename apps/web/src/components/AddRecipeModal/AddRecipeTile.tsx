import type { ReactNode } from 'react'

interface AddRecipeTileProps {
  icon: ReactNode
  title: string
  hint: string
  disabled: boolean
  onClick: () => void
}

const AddRecipeTile = ({
  icon,
  title,
  hint,
  disabled,
  onClick,
}: AddRecipeTileProps) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="flex flex-1 items-center gap-3 rounded-2xl bg-dialog-tile p-3.5 text-left shadow-[inset_0_0_0_1px_var(--color-divider)] cursor-pointer transition-colors motion-reduce:transition-none enabled:hover:bg-dialog-tile-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong disabled:cursor-default disabled:opacity-50"
  >
    <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-fill-strong text-fill-strong-icon">
      {icon}
    </span>
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[15px] font-semibold text-ink">{title}</span>
      <span className="text-[13px] text-ink-tertiary">{hint}</span>
    </span>
  </button>
)

export default AddRecipeTile
