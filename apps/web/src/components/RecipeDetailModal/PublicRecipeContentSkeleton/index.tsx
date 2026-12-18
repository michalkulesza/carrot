import { useTranslation } from 'react-i18next'
import Skeleton from '../../Skeleton'
import SkeletonText from '../../Skeleton/SkeletonText'

const NUTRITION_BOXES = 5
const INGREDIENT_ROWS = 6
const STEP_ROWS = 3

/** Decorative body of the shared recipe page (hero, nutrition, ingredients, steps). */
const PublicRecipeContentSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <Skeleton className="h-64 w-full" />
      <div className="mx-auto max-w-200 px-10 pb-1 pt-5">
        <div className="text-title font-bold leading-snug">
          <SkeletonText width="w-3/4" />
        </div>
        <div className="mt-2 flex gap-1.5">
          <Skeleton className="h-5.5 w-16 rounded-full" />
          <Skeleton className="h-5.5 w-20 rounded-full" />
        </div>
      </div>
      <div className="mx-auto flex max-w-200 flex-col gap-2 px-10 pt-5">
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: NUTRITION_BOXES }, (_, index) => (
            <Skeleton key={index} className="h-14.5 rounded-field" />
          ))}
        </div>
        <div className="flex min-h-11 items-center justify-between">
          <span className="text-sm text-ink-body">{t('recipes.serves')}</span>
          <Skeleton className="h-11 w-33 rounded-field" />
        </div>
        <Skeleton className="my-4 h-11 w-full rounded-xl" />
      </div>
      <div className="mx-auto max-w-200 px-10 pb-5">
        <section className="mb-5 mt-8">
          <SkeletonText className="mb-1 text-sm" width="w-24" />
          <ul className="space-y-1">
            {Array.from({ length: INGREDIENT_ROWS }, (_, index) => (
              <li key={index} className="flex items-start gap-2 text-subtitle">
                <Skeleton className="mt-1 h-4 w-4 shrink-0 rounded-sm" />
                <SkeletonText
                  className="flex-1"
                  width={index % 2 ? 'w-3/5' : 'w-4/5'}
                />
              </li>
            ))}
          </ul>
        </section>
        <section className="mb-5">
          <SkeletonText className="mb-1 text-sm" width="w-20" />
          <ol className="space-y-2">
            {Array.from({ length: STEP_ROWS }, (_, index) => (
              <li key={index} className="flex items-start gap-2 text-subtitle">
                <Skeleton className="mt-1 h-4 w-4 shrink-0 rounded-full" />
                <div className="flex-1">
                  <SkeletonText />
                  <SkeletonText width="w-2/3" />
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  )
}

export default PublicRecipeContentSkeleton
