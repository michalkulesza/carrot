import type { ReactNode } from 'react'

const SectionHeading = ({
  id,
  children,
}: {
  id?: string
  children: ReactNode
}) => (
  <h3
    id={id}
    className="text-xs font-extrabold uppercase tracking-[.08em] text-ink-tertiary"
  >
    {children}
  </h3>
)

export default SectionHeading
