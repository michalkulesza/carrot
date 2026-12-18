import { useTranslation } from 'react-i18next'
import Skeleton from '../../Skeleton'
import SkeletonRegion from '../../Skeleton/SkeletonRegion'
import SkeletonText from '../../Skeleton/SkeletonText'

const ROW_COUNT = 5
const NAME_WIDTHS = ['w-4/5', 'w-3/5', 'w-11/12', 'w-2/3'] as const

/** The selection bar and ingredient rows while the recipe, list or preferences load; same box model as the real ones. */
const PopoverListSkeleton = () => {
  const { t } = useTranslation()

  return (
    <SkeletonRegion className="flex min-h-0 flex-1 flex-col gap-1.5">
      <div className="flex items-center gap-2.5 px-1 py-2">
        <Skeleton className="h-5 w-5 shrink-0 rounded-md" />
        <SkeletonText className="flex-1 text-sm" width="w-24" />
        <span className="flex min-h-6 items-center px-1 text-meta font-semibold text-action-ink opacity-50">
          {t('addToList.selectAll')}
        </span>
        <span className="text-meta text-ink-tertiary">·</span>
        <span className="flex min-h-6 items-center px-1 text-meta font-semibold text-action-ink opacity-50">
          {t('addToList.none')}
        </span>
      </div>
      <div className="h-px bg-line" />
      <div className="-mx-1 min-h-0 flex-1 overflow-hidden px-1">
        {Array.from({ length: ROW_COUNT }, (_, index) => (
          <div key={index} className="flex items-center gap-2.5 px-1 py-1.75">
            <Skeleton className="h-5 w-5 shrink-0 rounded-md" />
            <SkeletonText className="w-17.5 shrink-0 text-sm" width="w-3/4" />
            <SkeletonText
              className="min-w-0 flex-1 text-sm"
              width={NAME_WIDTHS[index % NAME_WIDTHS.length]}
            />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  )
}

export default PopoverListSkeleton
