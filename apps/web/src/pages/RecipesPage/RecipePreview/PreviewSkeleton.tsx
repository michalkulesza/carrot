import { useTranslation } from 'react-i18next'
import Skeleton from '../../../components/Skeleton'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'
import SkeletonText from '../../../components/Skeleton/SkeletonText'

const STAT_LABEL_KEYS = [
  'preview.time',
  'preview.serves',
  'preview.kcal',
  'preview.protein',
] as const
const INGREDIENT_ROW_COUNT = 8
const INGREDIENT_NAME_WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-3/5']
const ACTION_CLASS =
  'flex h-11 flex-1 items-center justify-center rounded-control text-sm font-semibold'

/** The preview panel while the recipe detail loads: same blocks as hero, header, actions, stats and ingredients. */
const PreviewSkeleton = () => {
  const { t } = useTranslation()

  return (
    <SkeletonRegion className="flex flex-col gap-4">
      <Skeleton className="h-67.5 shrink-0 rounded-3xl" />
      <div className="flex flex-col gap-1">
        <SkeletonText
          className="text-display font-extrabold leading-[1.1] tracking-display"
          width="w-3/4"
        />
        <SkeletonText className="text-sm" width="w-1/2" />
      </div>
      <div className="flex gap-2">
        <span
          className={`${ACTION_CLASS} border border-line bg-surface-raised text-ink`}
        >
          {t('preview.plan')}
        </span>
        <span
          className={`${ACTION_CLASS} border border-line bg-surface-raised text-ink`}
        >
          {t('preview.addToList')}
        </span>
        <span className={`${ACTION_CLASS} bg-control text-ink-secondary`}>
          {t('preview.cook')}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {STAT_LABEL_KEYS.map((key) => (
          <div
            key={key}
            className="flex min-w-0 flex-col gap-0.75 rounded-2xl border border-line bg-surface-raised px-3.5 py-3"
          >
            <span className="text-label font-bold uppercase tracking-caps text-ink-tertiary">
              {t(key)}
            </span>
            <SkeletonText
              className="text-subtitle font-extrabold tracking-title"
              width="w-2/3"
            />
          </div>
        ))}
      </div>
      <section className="flex flex-col gap-1.5 rounded-popup border border-line bg-surface-raised px-4 py-3.5">
        <div className="flex items-center">
          <p className="text-body font-bold text-ink">
            {t('preview.ingredients')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-5">
          {Array.from({ length: INGREDIENT_ROW_COUNT }, (_, index) => (
            <div
              key={index}
              className="flex gap-2 border-t border-line py-2 text-meta text-ink"
            >
              <SkeletonText
                className="min-w-0 flex-1"
                width={INGREDIENT_NAME_WIDTHS[index % 4]}
              />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  )
}

export default PreviewSkeleton
