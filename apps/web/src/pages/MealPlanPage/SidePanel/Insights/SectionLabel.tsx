import type { ReactNode } from 'react'

interface SectionLabelProps {
  children: ReactNode
}

const SectionLabel = ({ children }: SectionLabelProps) => (
  <h3 className="text-label font-extrabold uppercase tracking-caps text-ink-tertiary">
    {children}
  </h3>
)

export default SectionLabel
