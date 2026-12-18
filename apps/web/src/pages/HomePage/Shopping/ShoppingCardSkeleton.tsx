import { useTranslation } from 'react-i18next'
import { ShoppingBag } from 'react-feather'
import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import { CARD } from '../styles'

/** The shopping card's body while the list loads; the caller supplies the section and wraps it in a region. */
const ShoppingCardSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className={`flex flex-1 flex-col gap-3 p-4 ${CARD}`}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-action-tint text-action-tint-ink"
        >
          <ShoppingBag size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-bold text-ink">
            {t('webHome.shopping.title')}
          </p>
          <SkeletonText className="text-xs" width="w-24" />
        </div>
        <span className="inline-flex min-h-6 shrink-0 items-center px-1 text-meta font-semibold text-action-ink">
          {t('home.seeAll')}
        </span>
      </div>
      <Skeleton className="h-1.5 rounded-full" />
      <SkeletonText className="text-xs leading-snug" width="w-3/4" />
    </div>
  )
}

export default ShoppingCardSkeleton
