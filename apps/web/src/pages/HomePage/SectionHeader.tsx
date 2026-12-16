import type { ReactNode } from 'react'

interface SectionHeaderProps {
  title: string
  /** Right-hand content: muted text or a "See all" link. */
  aside?: ReactNode
}

const SectionHeader = ({ title, aside }: SectionHeaderProps) => (
  <header className="flex min-h-7 min-w-0 items-baseline justify-between gap-3">
    <h2
      className="min-w-0 truncate text-subtitle font-bold text-ink"
      title={title}
    >
      {title}
    </h2>
    {aside}
  </header>
)

export default SectionHeader
