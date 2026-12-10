import { Star } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { useOverflowFade } from './useOverflowFade'
import { taxonomyLabel, type DishType } from '@carrot/shared/taxonomy'

interface DishTypeChipsProps {
  dishTypes: readonly DishType[]
  selectedDishType: DishType | null
  favourite: boolean
  onSelectAll: () => void
  onToggleFavourite: () => void
  onToggleDishType: (dishType: DishType) => void
}

const CHIP_CLASS =
  'flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'
const ACTIVE_CLASS = 'bg-fill-strong text-fill-strong-ink'
const IDLE_CLASS = 'bg-control text-ink-body hover:bg-control-hover'

const FADE_PX = 32

const fadeMask = (start: boolean, end: boolean): string | undefined => {
  if (!start && !end) return undefined
  const from = start ? `transparent, #000 ${FADE_PX}px` : '#000, #000'
  const to = end ? `#000 calc(100% - ${FADE_PX}px), transparent` : '#000, #000'

  return `linear-gradient(to right, ${from}, ${to})`
}

const chipClass = (active: boolean) =>
  `${CHIP_CLASS} ${active ? ACTIVE_CLASS : IDLE_CLASS}`

const DishTypeChips = ({
  dishTypes,
  selectedDishType,
  favourite,
  onSelectAll,
  onToggleFavourite,
  onToggleDishType,
}: DishTypeChipsProps) => {
  const { t } = useTranslation()
  const { ref, fade, onScroll } = useOverflowFade<HTMLDivElement>()
  const visible = dishTypes.includes(selectedDishType as DishType)
    ? dishTypes
    : selectedDishType
      ? [...dishTypes, selectedDishType]
      : dishTypes

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      style={{
        maskImage: fadeMask(fade.start, fade.end),
        WebkitMaskImage: fadeMask(fade.start, fade.end),
      }}
      role="group"
      aria-label={t('recipes.dishTypeFilter')}
      className="hidden shrink-0 items-center gap-2 overflow-x-auto px-6 py-3 scrollbar-hide md:flex"
    >
      <button
        type="button"
        aria-pressed={!favourite && !selectedDishType}
        onClick={onSelectAll}
        className={chipClass(!favourite && !selectedDishType)}
      >
        {t('browse.all')}
      </button>
      <button
        type="button"
        aria-pressed={favourite}
        onClick={onToggleFavourite}
        className={chipClass(favourite)}
      >
        <Star
          size={14}
          fill={favourite ? 'currentColor' : 'none'}
          aria-hidden={true}
        />
        {t('recipes.filterFavourites')}
      </button>
      {visible.map((dishType) => (
        <button
          key={dishType}
          type="button"
          aria-pressed={selectedDishType === dishType}
          onClick={() => onToggleDishType(dishType)}
          className={chipClass(selectedDishType === dishType)}
        >
          {taxonomyLabel(t, 'dishType', dishType)}
        </button>
      ))}
    </div>
  )
}

export default DishTypeChips
