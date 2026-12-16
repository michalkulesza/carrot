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
    className={`block text-label font-extrabold uppercase tracking-caps ${className}`}
  >
    {children}
  </span>
)

export default NextMealCardLabel
