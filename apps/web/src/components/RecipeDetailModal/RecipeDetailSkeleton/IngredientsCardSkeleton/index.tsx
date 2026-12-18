import { useTranslation } from 'react-i18next'
import Skeleton from '../../../Skeleton'
import SkeletonText from '../../../Skeleton/SkeletonText'

const INGREDIENT_ROWS = 6

const IngredientsCardSkeleton = () => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-1.5 rounded-control border border-line px-4.5 pb-2.5 pt-4">
      <div className="flex items-baseline gap-2">
        <p className="text-subtitle font-extrabold">
          {t('recipes.sectionIngredients')}
        </p>
        <Skeleton className="h-3.5 w-16 self-center rounded-full" />
        <span className="flex-1" />
        <Skeleton className="h-3.5 w-28 self-center rounded-full" />
      </div>
      <ul className="grid grid-cols-2 gap-x-7 gap-y-1">
        {Array.from({ length: INGREDIENT_ROWS }, (_, index) => (
          <li
            key={index}
            className="flex items-center gap-3 border-b border-line py-2"
          >
            <Skeleton className="h-4.5 w-4.5 shrink-0 rounded-[5px]" />
            <SkeletonText
              className="min-w-0 flex-1 text-body"
              width={index % 2 ? 'w-4/5' : 'w-full'}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

export default IngredientsCardSkeleton
