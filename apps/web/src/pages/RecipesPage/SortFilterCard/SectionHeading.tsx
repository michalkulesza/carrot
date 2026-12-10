import type { ReactNode } from 'react'

const SectionHeading = ({ children }: { children: ReactNode }) => (
  <h3 className="text-xs font-extrabold uppercase tracking-[.08em] text-ink-tertiary">
    {children}
  </h3>
)

export default SectionHeading
