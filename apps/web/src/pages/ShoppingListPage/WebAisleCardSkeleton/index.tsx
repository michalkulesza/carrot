import { useTranslation } from 'react-i18next'
import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'

const NAME_WIDTHS = ['w-3/5', 'w-1/2', 'w-2/3', 'w-4/5']
const ADD_ITEM_ROW_CLASS =
  'flex items-center gap-3 px-2.5 py-2 text-sm font-bold text-action-ink'

interface WebAisleCardSkeletonProps {
  /** How many item rows the card shows. */
  rows: number
  /** Varies the item name widths between cards. */
  seed: number
}

/** Decorative twin of `WebAisleCard`: the ring header, item rows and the "add item" row. */
const WebAisleCardSkeleton = ({ rows, seed }: WebAisleCardSkeletonProps) => {
  const { t } = useTranslation()

  return (
    <section className="mb-4 break-inside-avoid rounded-card border border-line bg-surface-raised p-2 shadow-grid-card">
      <div className="flex items-center gap-2.5 px-2.5 py-2">
        <Skeleton className="h-6.5 w-6.5 shrink-0 rounded-full" />
        <SkeletonText className="flex-1 text-subtitle font-bold" width="w-24" />
        <SkeletonText className="text-meta font-semibold" width="w-10" />
        <span className="h-4 w-4 shrink-0" />
      </div>
      <div className="mt-0.5 flex flex-col">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 px-2.5 py-2 pr-19"
          >
            <Skeleton className="h-5.5 w-5.5 shrink-0 rounded-full" />
            <SkeletonText
              className="min-w-0 flex-1 text-body"
              width={NAME_WIDTHS[(index + seed) % NAME_WIDTHS.length]}
            />
          </div>
        ))}
        <div className={ADD_ITEM_ROW_CLASS}>
          <span
            aria-hidden="true"
            className="flex h-5.5 w-5.5 shrink-0 items-center justify-center text-subtitle leading-none"
          >
            +
          </span>
          {t('shoppingList.addItem')}
        </div>
      </div>
    </section>
  )
}

export default WebAisleCardSkeleton
