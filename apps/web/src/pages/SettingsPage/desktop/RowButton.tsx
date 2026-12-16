import type { ReactNode } from 'react'

type RowButtonTone = 'outline' | 'accent' | 'danger'

interface RowButtonProps {
  children: ReactNode
  onClick: () => void
  tone?: RowButtonTone
  disabled?: boolean
  ariaLabel?: string
  className?: string
}

const TONE_CLASSES: Record<RowButtonTone, string> = {
  outline:
    'border border-line bg-surface-raised text-ink not-aria-disabled:hover:bg-control focus-visible:outline-action',
  accent:
    'bg-action text-action-foreground not-aria-disabled:hover:bg-action-hover focus-visible:outline-action',
  danger:
    'bg-danger-tint text-danger-ink not-aria-disabled:hover:brightness-95 focus-visible:outline-danger',
}

/**
 * Compact button used at the right of a settings row (Change, Manage, Switch, Export CSV...).
 * `disabled` sets `aria-disabled` and ignores clicks, so a button that is busy keeps focus.
 */
const RowButton = ({
  children,
  onClick,
  tone = 'outline',
  disabled = false,
  ariaLabel,
  className = '',
}: RowButtonProps) => (
  <button
    type="button"
    onClick={disabled ? undefined : onClick}
    aria-disabled={disabled || undefined}
    aria-label={ariaLabel}
    className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-field px-3.5 text-meta font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 aria-disabled:cursor-default aria-disabled:opacity-50 motion-reduce:transition-none ${TONE_CLASSES[tone]} ${className}`}
  >
    {children}
  </button>
)

export default RowButton
