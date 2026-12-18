import { useTranslation } from 'react-i18next'
import SkeletonText from '../../../components/Skeleton/SkeletonText'

/** Decorative twin of `ProgressCard`: the count line, the (disabled) "Clear done" label and the empty track. */
const ProgressCardSkeleton = () => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised px-5 py-4 shadow-grid-card">
      <div className="flex items-center gap-3">
        <SkeletonText
          className="flex-1 text-subtitle font-extrabold"
          width="w-44"
        />
        <span className="rounded-lg px-2 py-1 text-meta font-bold text-action-ink opacity-40">
          {t('shoppingList.clearDone')}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-control" />
    </section>
  )
}

export default ProgressCardSkeleton
