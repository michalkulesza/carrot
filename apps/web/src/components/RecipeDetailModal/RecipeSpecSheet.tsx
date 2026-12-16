import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { FOCUS_RING } from '../../utils/focusRing'
import PopupStepper from './PopupStepper'

interface RecipeSpecSheetProps {
  recipe: RecipeOut
  selectedServings: number | null
  onDecreaseServings: () => void
  onIncreaseServings: () => void
  wakeLockActive: boolean
  onToggleWakeLock: () => void
  desktop: boolean
}

const MACRO_COLORS = [
  'var(--color-protein)',
  'var(--color-fat)',
  'var(--color-carbs)',
] as const

const SpecRow = ({
  label,
  desktop,
  children,
}: {
  label: string
  desktop: boolean
  children: ReactNode
}) => (
  <div
    className={`flex items-center justify-between border-b border-line ${
      desktop ? 'py-2.5' : 'min-h-12 py-1.5'
    }`}
  >
    <span
      className={`font-semibold text-ink-secondary ${desktop ? 'text-sm' : 'text-body'}`}
    >
      {label}
    </span>
    {children}
  </div>
)

const RecipeSpecSheet = ({
  recipe,
  selectedServings,
  onDecreaseServings,
  onIncreaseServings,
  wakeLockActive,
  onToggleWakeLock,
  desktop,
}: RecipeSpecSheetProps) => {
  const { t } = useTranslation()
  const minutes = recipe.total_time_minutes
  const hours = minutes === null ? 0 : Math.floor(minutes / 60)
  const timeLabel =
    minutes === null
      ? ''
      : hours === 0
        ? t('recipes.durationMin', { count: minutes })
        : [
            t('recipes.durationHour', { count: hours }),
            minutes % 60 > 0
              ? t('recipes.durationMin', { count: minutes % 60 })
              : '',
          ]
            .filter(Boolean)
            .join(' ')
  const macros = [
    { label: t('recipes.protein'), grams: recipe.protein_per_serving },
    { label: t('recipes.fat'), grams: recipe.fat_per_serving },
    { label: t('recipes.carbs'), grams: recipe.carbs_per_serving },
  ]
  const macroTotal = macros.reduce((sum, macro) => sum + (macro.grams ?? 0), 0)
  const hasServings = recipe.servings !== null && recipe.servings > 0
  const value = desktop ? 'text-body' : 'text-body'

  return (
    <div className="flex flex-col border-t border-line">
      {minutes !== null && (
        <SpecRow label={t('recipes.totalTime')} desktop={desktop}>
          <span className={`font-extrabold ${value}`}>{timeLabel}</span>
        </SpecRow>
      )}
      {recipe.kcal_per_serving !== null && (
        <SpecRow label={t('recipes.calories')} desktop={desktop}>
          <span className={`font-extrabold ${value}`}>
            {recipe.kcal_per_serving} kcal
          </span>
        </SpecRow>
      )}
      {macroTotal > 0 && (
        <div
          className={`flex flex-col gap-2 border-b border-line ${
            desktop ? 'pb-3 pt-2.5' : 'pb-3.5 pt-3'
          }`}
        >
          <div className="flex justify-between">
            <span
              className={`font-semibold text-ink-secondary ${desktop ? 'text-sm' : 'text-body'}`}
            >
              {t('recipes.macros')}
            </span>
            <span className="text-meta font-semibold text-ink-tertiary">
              {t('recipes.perServing')}
            </span>
          </div>
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
            {macros.map((macro, i) => (
              <div
                key={macro.label}
                style={{ flex: macro.grams ?? 0, background: MACRO_COLORS[i] }}
              />
            ))}
          </div>
          <div className="flex justify-between text-meta font-bold">
            {macros.map((macro, i) => (
              <span key={macro.label} className="flex items-center gap-1.25">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ background: MACRO_COLORS[i] }}
                />
                {macro.label} {macro.grams ?? 0}g
              </span>
            ))}
          </div>
        </div>
      )}
      {hasServings && selectedServings !== null && (
        <SpecRow label={t('recipes.serves')} desktop={desktop}>
          <PopupStepper
            servings={selectedServings}
            onDecrease={onDecreaseServings}
            onIncrease={onIncreaseServings}
            desktop={desktop}
          />
        </SpecRow>
      )}
      {'wakeLock' in navigator && (
        <div
          className={`flex items-center justify-between border-b border-line ${
            desktop ? 'py-2.5' : 'min-h-15 gap-3'
          }`}
        >
          <div className="flex flex-col">
            <span
              className={
                desktop
                  ? 'text-sm font-semibold text-ink-secondary'
                  : 'text-body font-bold text-ink'
              }
            >
              {t('settings.screenAwake')}
            </span>
            <span
              className={`text-ink-tertiary ${desktop ? 'text-xs' : 'text-meta'}`}
            >
              {t('recipes.screenAwakeHint')}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={wakeLockActive}
            aria-label={t('settings.screenAwake')}
            onClick={onToggleWakeLock}
            className={`relative shrink-0 cursor-pointer rounded-full transition-colors duration-200 motion-reduce:transition-none before:absolute before:-inset-y-px before:inset-x-0 before:content-[''] ${FOCUS_RING} ${
              desktop ? 'h-5.5 w-10' : 'h-7 w-12'
            } ${wakeLockActive ? 'bg-action' : 'bg-toggle-off'}`}
          >
            <span
              className={`absolute left-0.5 top-0.5 rounded-full bg-surface-raised shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-transform duration-200 motion-reduce:transition-none ${
                desktop ? 'h-4.5 w-4.5' : 'h-6 w-6'
              } ${
                wakeLockActive
                  ? desktop
                    ? 'translate-x-4.5'
                    : 'translate-x-5'
                  : ''
              }`}
            />
          </button>
        </div>
      )}
    </div>
  )
}

export default RecipeSpecSheet
