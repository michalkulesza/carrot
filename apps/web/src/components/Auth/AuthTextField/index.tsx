import type { InputHTMLAttributes, ReactNode } from 'react'
import { FIELD_FOCUS_RING } from '../../../utils/focusRing'

type FieldTone = 'default' | 'valid'
type TrailingSize = 'badge' | 'text'

interface AuthTextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  labelAside?: ReactNode
  trailing?: ReactNode
  trailingSize?: TrailingSize
  tone?: FieldTone
  /**
   * Field-level error. Sets `aria-invalid`, turns the border red, and renders the message
   * (`role="alert"`) tied to the input by `aria-describedby`. Leave a page-level `AuthError`
   * for the form as a whole; do not show the same message in both.
   */
  error?: string | null
  /** Helper text under the field, tied to the input by `aria-describedby`. */
  hint?: string
  children?: ReactNode
}

const TONE_CLASSES: Record<FieldTone, string> = {
  default: 'border-input-border',
  valid: 'border-success-check/50',
}

const TRAILING_PADDING: Record<TrailingSize, string> = {
  badge: 'pr-11',
  text: 'pr-16',
}

const AuthTextField = ({
  id,
  label,
  labelAside,
  trailing,
  trailingSize = 'badge',
  tone = 'default',
  error,
  hint,
  children,
  className = '',
  'aria-describedby': describedBy,
  ...inputProps
}: AuthTextFieldProps) => {
  const paddingClass = trailing ? TRAILING_PADDING[trailingSize] : 'pr-3.5'
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedByIds =
    [describedBy, error ? errorId : null, hint ? hintId : null]
      .filter(Boolean)
      .join(' ') || undefined
  const toneClass = error ? 'border-danger' : TONE_CLASSES[tone]

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-bold text-ink">
          {label}
        </label>
        {labelAside && (
          <span className="text-meta font-semibold text-ink-placeholder">
            {labelAside}
          </span>
        )}
      </div>
      <div className="relative flex items-center">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByIds}
          className={`h-(--size-control) w-full rounded-xl border-[1.5px] bg-surface-raised pl-3.5 text-base text-ink transition-colors placeholder:text-ink-placeholder focus:border-action ${FIELD_FOCUS_RING} disabled:opacity-60 lg:h-12 ${toneClass} ${paddingClass} ${className}`}
          {...inputProps}
        />
        {trailing && <div className="absolute right-3 flex">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-meta text-ink-tertiary">
          {hint}
        </p>
      )}
      {children}
    </div>
  )
}

export default AuthTextField
