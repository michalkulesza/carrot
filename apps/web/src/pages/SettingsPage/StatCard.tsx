import SkeletonText from '../../components/Skeleton/SkeletonText'

interface StatCardProps {
  value: string | number | null
  label: string
  /** The stats are still loading: show a number-sized placeholder instead of the dash. */
  isLoading?: boolean
}

const StatCard = ({ value, label, isLoading = false }: StatCardProps) => {
  return (
    <div className="flex-1 flex flex-col items-center gap-1 rounded-xl bg-surface-card py-4 px-2">
      {isLoading ? (
        <SkeletonText className="text-title font-bold" width="w-8" />
      ) : (
        <span className="text-title font-bold text-ink">{value ?? '—'}</span>
      )}
      <span className="text-xs text-ink-tertiary text-center">{label}</span>
    </div>
  )
}

export default StatCard
