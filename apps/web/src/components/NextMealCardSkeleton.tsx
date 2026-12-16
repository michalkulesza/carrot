import { useTranslation } from 'react-i18next'

interface NextMealCardSkeletonProps {
  compact?: boolean
  className?: string
}

// Mirrors NextMealCard's loaded layout line for line so the sidebar keeps its
// height when the real card replaces it.
const NextMealCardSkeleton = ({
  compact = false,
  className = '',
}: NextMealCardSkeletonProps) => {
  const { t } = useTranslation()

  if (compact) {
    return (
      <div
        role="status"
        aria-label={t('common.loading')}
        className={`flex w-full justify-center ${className}`}
      >
        <div className="h-11 w-11 animate-pulse motion-reduce:animate-none rounded-xl bg-tonight" />
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className={`flex w-full flex-col gap-2.5 rounded-2xl bg-tonight p-3 ${className}`}
    >
      <div className="flex h-4 items-center">
        <div className="h-2.5 w-16 animate-pulse motion-reduce:animate-none rounded bg-tonight-ink/15" />
      </div>
      <div className="h-[110px] w-full animate-pulse motion-reduce:animate-none rounded-xl bg-tonight-ink/10" />
      <div className="flex h-[19px] items-center">
        <div className="h-3.5 w-3/4 animate-pulse motion-reduce:animate-none rounded bg-tonight-ink/15" />
      </div>
      <div className="h-9 w-full animate-pulse motion-reduce:animate-none rounded-xl bg-tonight-ink/10" />
    </div>
  )
}

export default NextMealCardSkeleton
