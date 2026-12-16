import type { InputHTMLAttributes } from 'react'

interface ModalTextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  hint?: string
}

/** Labelled input in the style of the household modals. */
const ModalTextField = ({
  id,
  label,
  hint,
  className = '',
  ...inputProps
}: ModalTextFieldProps) => (
  <div className="flex flex-col gap-1">
    <label className="text-sm font-medium" htmlFor={id}>
      {label}
    </label>
    <input
      id={id}
      className={`rounded-lg border border-input-border bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-placeholder focus:outline-none focus:ring-2 focus:ring-action/30 disabled:opacity-60 ${className}`}
      {...inputProps}
    />
    {hint && <p className="text-xs text-ink-tertiary">{hint}</p>}
  </div>
)

export default ModalTextField
