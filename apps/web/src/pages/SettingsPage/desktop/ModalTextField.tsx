import type { InputHTMLAttributes } from 'react'
import { FIELD_FOCUS_RING } from '../../../utils/focusRing'

interface ModalTextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  /** Helper text under the field, tied to the input by `aria-describedby`. */
  hint?: string
  /**
   * Field-level error. Sets `aria-invalid`, turns the border red, and renders the message
   * (`role="alert"`) tied to the input by `aria-describedby`.
   */
  error?: string | null
}

/** Labelled input in the style of the household modals. */
const ModalTextField = ({
  id,
  label,
  hint,
  error,
  className = '',
  'aria-describedby': describedBy,
  ...inputProps
}: ModalTextFieldProps) => {
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedByIds =
    [describedBy, error ? errorId : null, hint ? hintId : null]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedByIds}
        className={`rounded-lg border bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-placeholder ${FIELD_FOCUS_RING} disabled:opacity-60 ${error ? 'border-danger' : 'border-input-border'} ${className}`}
        {...inputProps}
      />
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-xs text-ink-tertiary">
          {hint}
        </p>
      )}
    </div>
  )
}

export default ModalTextField
