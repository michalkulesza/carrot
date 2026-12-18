import type { ReactNode } from 'react'

interface StatTileProps {
  value: ReactNode
  label: string
}

const StatTile = ({ value, label }: StatTileProps) => (
  <div className="flex-1 rounded-xl bg-surface-card px-3 py-2.5">
    <div className="text-title font-bold leading-tight text-ink">{value}</div>
    <div className="mt-0.5 text-label leading-snug text-ink-secondary">
      {label}
    </div>
  </div>
)

export default StatTile
