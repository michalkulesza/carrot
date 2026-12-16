import type { ReactNode } from 'react'

interface SectionHeaderProps {
  title: string
  /** Id of the heading, so the surrounding `section` can point `aria-labelledby` at it. */
  id?: string
  /** Right-hand content: muted text or a "See all" link. */
  aside?: ReactNode
}

const SectionHeader = ({ title, id, aside }: SectionHeaderProps) => (
  <header className="flex min-h-7 min-w-0 items-baseline justify-between gap-3">
    <h2
      id={id}
      className="line-clamp-2 min-w-0 break-words text-subtitle font-bold text-ink"
    >
      {title}
    </h2>
    {aside}
  </header>
)

export default SectionHeader
