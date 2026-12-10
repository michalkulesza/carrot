import type { ReactNode } from 'react'

interface AddRecipePrimaryButtonProps {
  label: string
  disabled: boolean
  icon?: ReactNode
}

const AddRecipePrimaryButton = ({
  label,
  disabled,
  icon,
}: AddRecipePrimaryButtonProps) => (
  <button
    type="submit"
    disabled={disabled}
    className="flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[13px] bg-fill-strong px-[18px] text-[15px] font-semibold text-fill-strong-ink shadow-fill-strong cursor-pointer transition-opacity motion-reduce:transition-none enabled:hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong disabled:cursor-default disabled:opacity-40"
  >
    {icon}
    {label}
  </button>
)

export default AddRecipePrimaryButton
