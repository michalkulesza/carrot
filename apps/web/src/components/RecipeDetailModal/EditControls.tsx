import type { ReactNode, Ref } from 'react'
import { FOCUS_RING } from '../../utils/focusRing'

export const GripIcon = ({ className = '' }: { className?: string }) => (
  <svg
    width="12"
    height="16"
    viewBox="0 0 12 16"
    fill="currentColor"
    aria-hidden="true"
    className={`shrink-0 text-ink-tertiary ${className}`}
  >
    <circle cx="3" cy="3" r="1.5" />
    <circle cx="9" cy="3" r="1.5" />
    <circle cx="3" cy="8" r="1.5" />
    <circle cx="9" cy="8" r="1.5" />
    <circle cx="3" cy="13" r="1.5" />
    <circle cx="9" cy="13" r="1.5" />
  </svg>
)

export const CloseGlyph = ({ size = 14 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
)

export const AddRowButton = ({
  onClick,
  className = '',
  buttonRef,
  children,
}: {
  onClick: () => void
  className?: string
  buttonRef?: Ref<HTMLButtonElement>
  children: ReactNode
}) => (
  <button
    ref={buttonRef}
    type="button"
    onClick={onClick}
    className={`flex items-center justify-center rounded-xl border-[1.5px] border-dashed border-line text-body font-extrabold text-action-ink hover:border-action/40 hover:bg-action-tint lg:text-sm ${FOCUS_RING} ${className}`}
  >
    {children}
  </button>
)

export const SectionHeading = ({
  title,
  count,
  children,
}: {
  title: string
  count: string
  children?: ReactNode
}) => (
  <div className="flex items-center gap-2 lg:gap-2.5">
    <h2 className="text-title font-extrabold lg:text-subtitle">{title}</h2>
    <span className="flex-1 text-sm font-semibold text-ink-tertiary">
      {count}
    </span>
    {children}
  </div>
)
