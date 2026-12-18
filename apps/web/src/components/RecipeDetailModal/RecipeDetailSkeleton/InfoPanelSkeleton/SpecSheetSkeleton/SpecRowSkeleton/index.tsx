import Skeleton from '../../../../../Skeleton'

const SpecRowSkeleton = ({
  label,
  desktop,
  valueClass,
}: {
  label: string
  desktop: boolean
  valueClass: string
}) => (
  <p
    className={`flex items-center justify-between border-b border-line ${
      desktop ? 'py-2.5' : 'min-h-12 py-1.5'
    }`}
  >
    <span
      className={`font-semibold text-ink-secondary ${desktop ? 'text-sm' : 'text-body'}`}
    >
      {label}
    </span>
    <Skeleton className={`rounded-full ${valueClass}`} />
  </p>
)

export default SpecRowSkeleton
