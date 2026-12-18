import { Star } from 'react-feather'
import { useTranslation } from 'react-i18next'
import Skeleton from '../../../components/Skeleton'

const DISH_TYPE_WIDTHS = ['w-23', 'w-16', 'w-16', 'w-16', 'w-20', 'w-18']
const CHIP_CLASS =
  'flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold'

/** Decorative twin of `DishTypeChips`: the known "All" and "Favourites" chips, then dish types still to arrive. */
const DishTypeChipsSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="hidden shrink-0 items-center gap-2 overflow-hidden px-6 py-3 md:flex">
      <span className={`${CHIP_CLASS} bg-fill-strong text-fill-strong-ink`}>
        {t('browse.all')}
      </span>
      <span className={`${CHIP_CLASS} bg-control text-ink-body`}>
        <Star size={14} aria-hidden={true} />
        {t('recipes.filterFavourites')}
      </span>
      {DISH_TYPE_WIDTHS.map((width, index) => (
        <Skeleton
          key={index}
          className={`h-9 shrink-0 rounded-full ${width}`}
        />
      ))}
    </div>
  )
}

export default DishTypeChipsSkeleton
