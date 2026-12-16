import { useTranslation } from 'react-i18next'
import { BookOpen, Play } from 'react-feather'
import type { MealPlanEntry } from '@carrot/shared/types'
import DishMenuButton from '../DishMenuButton'
import { FOCUS_RING, HOVER_TRANSITION } from '../styles'
import { useTonightActions } from './useTonightActions'

interface TonightButtonsProps {
  entry: MealPlanEntry
  todayIso: string
  weekStartDay: number
}

const BUTTON = `inline-flex h-11.5 items-center justify-center gap-2 rounded-control text-body font-bold ${HOVER_TRANSITION} ${FOCUS_RING}`
const NEUTRAL =
  'bg-home-tonight-control text-home-tonight-ink hover:bg-home-tonight-control-hover'

/** Start cooking, View recipe and the ··· menu (with its "Add to shopping list" popover). */
const TonightButtons = ({
  entry,
  todayIso,
  weekStartDay,
}: TonightButtonsProps) => {
  const { t, i18n } = useTranslation()
  const { startCooking, viewRecipe } = useTonightActions(
    entry.recipe?.id ?? null
  )
  const isRecipe = entry.recipe !== null

  return (
    <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-1">
      {isRecipe && (
        <>
          <button
            type="button"
            onClick={startCooking}
            className={`${BUTTON} bg-action px-5 text-action-foreground hover:bg-action-hover`}
          >
            <Play size={16} fill="currentColor" aria-hidden="true" />
            {t('tonight.startCooking')}
          </button>
          <button
            type="button"
            onClick={viewRecipe}
            className={`${BUTTON} px-5 ${NEUTRAL}`}
          >
            <BookOpen size={16} aria-hidden="true" />
            {t('mealPlan.viewRecipe')}
          </button>
        </>
      )}
      <DishMenuButton
        entry={entry}
        todayIso={todayIso}
        weekStartDay={weekStartDay}
        locale={i18n.language}
        iconSize={18}
        className={`${BUTTON} size-11.5 ${NEUTRAL}`}
      />
    </div>
  )
}

export default TonightButtons
