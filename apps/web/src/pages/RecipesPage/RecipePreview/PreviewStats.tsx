import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { formatCookingTime } from '../../../utils/formatCookingTime'
import EmptyDash from '../../../components/RecipesTable/EmptyDash'
import { formatGrams } from './helpers'

interface PreviewStatsProps {
  recipe: RecipeOut
}

const Stat = ({
  label,
  value,
}: {
  label: string
  value: string | number | null
}) => (
  <div className="flex min-w-0 flex-col gap-0.75 rounded-2xl border border-line bg-surface-raised px-3.5 py-3">
    <span className="text-label font-bold uppercase tracking-caps text-ink-tertiary">
      {label}
    </span>
    <span className="truncate text-subtitle font-extrabold tracking-title tabular-nums text-ink">
      {value ?? <EmptyDash />}
    </span>
  </div>
)

const PreviewStats = ({ recipe }: PreviewStatsProps) => {
  const { t, i18n } = useTranslation()

  return (
    <div className="grid grid-cols-4 gap-2.5">
      <Stat
        label={t('preview.time')}
        value={
          recipe.total_time_minutes == null
            ? null
            : formatCookingTime(recipe.total_time_minutes, t)
        }
      />
      <Stat label={t('preview.serves')} value={recipe.servings} />
      <Stat label={t('preview.kcal')} value={recipe.kcal_per_serving} />
      <Stat
        label={t('preview.protein')}
        value={formatGrams(recipe.protein_per_serving, t, i18n.language)}
      />
    </div>
  )
}

export default PreviewStats
