interface StatCardProps {
  value: string | number | null
  label: string
}

const StatCard = ({ value, label }: StatCardProps) => {
  return (
    <div className="flex-1 flex flex-col items-center gap-1 rounded-xl bg-surface-card py-4 px-2">
      <span className="text-title font-bold text-ink">{value ?? '—'}</span>
      <span className="text-xs text-ink-tertiary text-center">{label}</span>
    </div>
  )
}

export default StatCard
