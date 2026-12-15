import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import AddWeekButton from './AddWeekButton'
import HeaderIconButton from '../../components/HeaderIconButton'
import HeaderMenuButton from './HeaderMenuButton'
import WeekStepper from './WeekStepper'
import { formatWeekRange } from './weekUtils'

interface MealPlanHeaderProps {
  start: string
  offset: number
  locale: string
  weekRecipes: RecipeOut[]
  exportDisabled: boolean
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onPrint: () => void
  onExport: () => void
}

const ICON_PRINT =
  'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z'

const MealPlanHeader = ({
  start,
  offset,
  locale,
  weekRecipes,
  exportDisabled,
  onPrev,
  onNext,
  onToday,
  onPrint,
  onExport,
}: MealPlanHeaderProps) => {
  const { t } = useTranslation()

  return (
    <header className="flex flex-wrap items-center gap-2.5">
      <h1 className="text-[28px] font-extrabold tracking-[-0.03em] text-ink">
        {t('mealPlan.title')}
      </h1>
      <div className="flex-1" />
      <WeekStepper
        start={start}
        offset={offset}
        locale={locale}
        onPrev={onPrev}
        onNext={onNext}
        onToday={onToday}
      />
      <AddWeekButton
        recipes={weekRecipes}
        rangeLabel={formatWeekRange(start, locale)}
      />
      <HeaderIconButton
        iconPath={ICON_PRINT}
        label={t('mealPlan.print')}
        disabled={exportDisabled}
        onClick={onPrint}
      />
      <HeaderMenuButton
        exportDisabled={exportDisabled}
        onExport={onExport}
        onToday={onToday}
      />
    </header>
  )
}

export default MealPlanHeader
