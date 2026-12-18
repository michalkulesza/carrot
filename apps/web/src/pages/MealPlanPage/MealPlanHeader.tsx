import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import AddWeekButton from './AddWeekButton'
import HeaderIconButton from '../../components/HeaderIconButton'
import HeaderMenuButton from './HeaderMenuButton'
import { ICON_PRINT } from './planStyles'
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
      <h1 className="text-display font-extrabold tracking-display text-ink">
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
