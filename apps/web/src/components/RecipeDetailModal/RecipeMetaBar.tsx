import { PlayCircle, Type } from 'react-feather'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import HouseholdAvatarIndicators from '../HouseholdAvatarIndicators'
import NutritionBoxGrid from '../NutritionBoxGrid'
import { getHeaderBg, type EditState, type Mode } from './helpers'
import ServingStepper from './ServingStepper'
import { formatCookingTime } from '../../utils/formatCookingTime'

type NutritionField =
  | 'servings'
  | 'totalTimeMinutes'
  | 'kcal'
  | 'protein'
  | 'fat'
  | 'carbs'
const NUTRITION_FIELDS: readonly NutritionField[] = [
  'totalTimeMinutes',
  'servings',
  'kcal',
  'protein',
  'fat',
  'carbs',
]

interface RecipeMetaBarProps {
  recipe: RecipeOut
  draft: EditState
  mode: Mode
  onNutritionChange: (field: NutritionField, value: string) => void
  wakeLockActive: boolean
  onToggleWakeLock: () => void
  fontSizeIndex: number
  onFontSizeChange: (index: number) => void
  onCancelMode: () => void
  selectedServings: number | null
  onDecreaseServings: () => void
  onIncreaseServings: () => void
  onOpenCookMode: () => void
  readOnly?: boolean
  primaryAction?: { label: string; onClick: () => void; disabled: boolean }
  primaryActionContent?: ReactNode
  twoColumn?: boolean
}

const TEXT_SIZES = [14, 15, 17, 22, 28] as const

const RecipeMetaBar = ({
  recipe,
  draft,
  mode,
  onNutritionChange,
  wakeLockActive,
  onToggleWakeLock,
  fontSizeIndex,
  onFontSizeChange,
  onCancelMode,
  selectedServings,
  onDecreaseServings,
  onIncreaseServings,
  onOpenCookMode,
  readOnly = false,
  primaryAction,
  primaryActionContent,
  twoColumn = false,
}: RecipeMetaBarProps) => {
  const { t } = useTranslation()
  const r = recipe
  const headerBg = getHeaderBg(mode)
  const editing = mode === 'editing'
  const hasScalableServings = recipe.servings !== null && recipe.servings > 0
  const hasSteps = recipe.components.some(
    (component) => component.steps.length > 0
  )
  const provenance = r.nutrition_provenance
  const isAi = (status: string | undefined) => !editing && status === 'ai'
  const valueLabel = (label: string, status: string | undefined) =>
    isAi(status) ? `${label} · ${t('recipes.valueAi')}` : label

  const kcalStatus = provenance?.kcal_per_serving?.status
  const proteinStatus = provenance?.protein_per_serving?.status
  const fatStatus = provenance?.fat_per_serving?.status
  const carbsStatus = provenance?.carbs_per_serving?.status

  const nutritionItems = [
    {
      label: valueLabel(
        editing ? t('recipes.totalTimeMinutes') : t('recipes.totalTime'),
        r.total_time_provenance?.status
      ),
      value: editing
        ? draft.totalTimeMinutes
        : formatCookingTime(r.total_time_minutes, t),
      accessibilityLabel: t('recipes.totalTime'),
    },
    {
      label: t('recipes.serves'),
      value: editing ? draft.servings : (r.servings?.toString() ?? ''),
      accessibilityLabel: t('recipes.serves'),
    },
    {
      label: valueLabel(t('recipes.colKcal'), kcalStatus),
      value: editing ? draft.kcal : (r.kcal_per_serving?.toString() ?? ''),
      accessibilityLabel: t('recipes.kcalPerServing'),
      showDisclaimer: isAi(kcalStatus),
    },
    {
      label: valueLabel(t('recipes.protein'), proteinStatus),
      value: editing
        ? draft.protein
        : r.protein_per_serving === null
          ? ''
          : `${r.protein_per_serving}${readOnly ? 'g' : ''}`,
      accessibilityLabel: t('recipes.proteinPerServing'),
      showDisclaimer: isAi(proteinStatus),
      blurred: readOnly,
    },
    {
      label: valueLabel(t('recipes.fat'), fatStatus),
      value: editing
        ? draft.fat
        : r.fat_per_serving === null
          ? ''
          : `${r.fat_per_serving}${readOnly ? 'g' : ''}`,
      accessibilityLabel: t('recipes.fatPerServing'),
      showDisclaimer: isAi(fatStatus),
      blurred: readOnly,
    },
    {
      label: valueLabel(t('recipes.carbs'), carbsStatus),
      value: editing
        ? draft.carbs
        : r.carbs_per_serving === null
          ? ''
          : `${r.carbs_per_serving}${readOnly ? 'g' : ''}`,
      accessibilityLabel: t('recipes.carbsPerServing'),
      showDisclaimer: isAi(carbsStatus),
      blurred: readOnly,
    },
  ]
  const visibleNutritionItems = editing
    ? nutritionItems
    : nutritionItems.filter((_, index) => index !== 1)

  const handleNutritionChangeValue = (index: number, value: string) => {
    const field = NUTRITION_FIELDS[index]
    if (field) onNutritionChange(field, value)
  }

  return (
    <div
      className={`${readOnly ? 'mx-auto max-w-200' : ''} ${twoColumn ? 'px-10 lg:px-0' : 'px-10'} pt-5 pb-0 flex flex-col gap-2 ${headerBg}`}
    >
      <NutritionBoxGrid
        editing={editing}
        items={visibleNutritionItems}
        onChangeValue={handleNutritionChangeValue}
        disclaimerText={t('recipes.nutritionEstimateDisclaimer')}
      />
      {mode === 'view' && hasScalableServings && selectedServings !== null && (
        <ServingStepper
          servings={selectedServings}
          onDecrease={onDecreaseServings}
          onIncrease={onIncreaseServings}
        />
      )}
      {!readOnly && <HouseholdAvatarIndicators recipe={r} />}

      {primaryActionContent ??
        (primaryAction && mode === 'view' && (
          <button
            type="button"
            onClick={primaryAction.onClick}
            disabled={primaryAction.disabled}
            className="my-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-action px-4 py-3 text-sm font-semibold text-action-foreground shadow-sm transition hover:brightness-95 disabled:cursor-default disabled:opacity-60"
          >
            {primaryAction.label}
          </button>
        ))}
      {!readOnly && mode === 'view' && (
        <div className="border-y border-line divide-y divide-line">
          {'wakeLock' in navigator && (
            <div className="flex items-center justify-between py-2.5">
              <span className="text-sm text-ink-body">
                {t('settings.screenAwake')}
              </span>
              <label className="relative inline-flex cursor-pointer items-center">
                <input
                  type="checkbox"
                  checked={wakeLockActive}
                  onChange={onToggleWakeLock}
                  className="peer sr-only"
                  aria-label={t('settings.screenAwake')}
                />
                <span className="h-6 w-11 rounded-full bg-toggle-off transition-colors peer-checked:bg-action peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-surface-raised after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />
              </label>
            </div>
          )}
          <label className="flex items-center justify-between gap-4 py-2.5">
            <span className="text-sm text-ink-body">
              {t('settings.textSize')}
            </span>
            <div className="flex items-center gap-2 text-ink-secondary">
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              <input
                type="range"
                min="0"
                max={TEXT_SIZES.length - 1}
                step="1"
                value={fontSizeIndex}
                onChange={(e) => onFontSizeChange(Number(e.target.value))}
                aria-label={t('settings.textSize')}
                className="w-28 accent-action"
              />
              <Type className="h-5 w-5" aria-hidden="true" />
            </div>
          </label>
        </div>
      )}
      {!readOnly && mode === 'view' && (
        <button
          type="button"
          onClick={onOpenCookMode}
          disabled={!hasSteps}
          className="my-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-action px-4 py-3 text-sm font-semibold text-action-foreground shadow-sm transition hover:brightness-95"
        >
          <PlayCircle size={18} aria-hidden="true" /> {t('cookMode.start')}
        </button>
      )}
      {!readOnly && mode === 'view' && !hasSteps && (
        <p className="text-center text-sm text-ink-secondary">
          {t('recipes.cookModeUnavailable')}
        </p>
      )}
      {mode === 'editing' && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={onCancelMode}
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-allergen text-allergen-ink hover:bg-note transition-colors"
          >
            <span aria-hidden="true">✎</span> {t('recipes.editingTapToCancel')}
          </button>
        </div>
      )}
      {mode === 'confirming' && (
        <div className="flex items-center gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-danger-tint text-danger-ink">
            {t('recipes.deleteThisRecipe')}
          </span>
        </div>
      )}
    </div>
  )
}

export default RecipeMetaBar
