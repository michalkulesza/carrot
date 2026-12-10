import type { ReactNode } from 'react'

interface NextMealCardLabelProps {
  children: ReactNode
  className?: string
}

const NextMealCardLabel = ({
  children,
  className = 'text-tonight-muted',
}: NextMealCardLabelProps) => (
  <span
    className={`block text-[11px] font-extrabold uppercase tracking-[.08em] ${className}`}
  >
    {children}
  </span>
)

export default NextMealCardLabel
