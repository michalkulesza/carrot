import type { ReactNode } from 'react'

interface SectionLabelProps {
  children: ReactNode
}

const SectionLabel = ({ children }: SectionLabelProps) => (
  <h3 className="text-[11px] font-extrabold uppercase tracking-[.08em] text-ink-tertiary">
    {children}
  </h3>
)

export default SectionLabel
