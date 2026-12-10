import type { ReactNode } from 'react'

interface ActivityCardProps {
  title: string
  summary: string
  children: ReactNode
}

const ActivityCard = ({ title, summary, children }: ActivityCardProps) => (
  <section
    aria-label={title}
    className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface-raised p-3 shadow-sidebar-card"
  >
    <header className="flex items-baseline justify-between gap-2">
      <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
        {title}
      </h2>
      <p role="status" className="text-xs font-semibold text-ink-secondary">
        {summary}
      </p>
    </header>
    {children}
  </section>
)

export default ActivityCard
