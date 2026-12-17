import { useId, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, List, Repeat, X } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { useWakeLock } from '../../hooks/useWakeLock'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { FOCUS_RING } from '../../utils/focusRing'
import { RAIL_VISIBLE_STORAGE_KEY } from './helpers'
import type { StepRequest } from './cookStart'
import CookIngredientRail from './CookIngredientRail'
import CookTimers from './CookTimers'
import { useCookSteps } from './useCookSteps'

const SWIPE_DISTANCE_PX = 70

const readRailVisible = () => {
  try {
    return localStorage.getItem(RAIL_VISIBLE_STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

const writeRailVisible = (visible: boolean) => {
  try {
    localStorage.setItem(RAIL_VISIBLE_STORAGE_KEY, visible ? '1' : '0')
  } catch {
    // Storage unavailable (private mode / quota) — preference just isn't kept.
  }
}

const CookMode = ({
  recipe,
  onClose,
  unitSystem,
  showOriginal,
  onToggleShowOriginal,
  servingScale,
  stepRequest = null,
  onStepHandled,
}: {
  stepRequest?: StepRequest | null
  onStepHandled?: () => void
  recipe: RecipeOut
  onClose: () => void
  unitSystem: string
  showOriginal: boolean
  onToggleShowOriginal: () => void
  servingScale: number
}) => {
  const { t } = useTranslation()
  const cookRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const { steps, index, step, go } = useCookSteps(
    recipe,
    stepRequest,
    onStepHandled,
    cookRef
  )
  const unitsToggleLabel = t(
    showOriginal ? 'conversion.showConverted' : 'conversion.showOriginal'
  )
  const [railVisible, setRailVisible] = useState(() => readRailVisible())
  const touchStart = useRef<number | null>(null)
  useDialogFocus(cookRef, { isOpen: true, onClose })

  useWakeLock(true)

  if (!step) return null
  const toggleRail = () => {
    setRailVisible((current) => {
      const next = !current
      writeRailVisible(next)

      return next
    })
  }

  const iconButton = `rounded-full p-3 hover:bg-control ${FOCUS_RING}`
  const stepProgress = t('cookMode.stepProgress', {
    current: index + 1,
    total: steps.length,
  })

  return (
    <div
      ref={cookRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-modal select-none overflow-y-auto bg-surface-card text-ink focus:outline-none"
      onTouchStart={(e) => {
        touchStart.current = e.touches[0]?.clientX ?? null
      }}
      onTouchEnd={(e) => {
        if (touchStart.current === null) return
        const endX = e.changedTouches[0]?.clientX
        if (endX === undefined) return
        const delta = endX - touchStart.current
        if (Math.abs(delta) > SWIPE_DISTANCE_PX)
          go(index + (delta < 0 ? 1 : -1))
        touchStart.current = null
      }}
    >
      <div className="mx-auto flex min-h-full max-w-4xl flex-col px-5 pb-8 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-10">
        <header className="flex items-center gap-3">
          <h1
            id={titleId}
            className="min-w-0 flex-1 truncate font-serif text-subtitle font-semibold tracking-tight sm:text-title"
          >
            {recipe.title}
          </h1>
          {unitSystem !== 'original' && (
            <button
              type="button"
              onClick={onToggleShowOriginal}
              className={`${iconButton} text-ink-secondary`}
              aria-label={unitsToggleLabel}
              title={unitsToggleLabel}
            >
              <Repeat size={22} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleRail}
            aria-pressed={railVisible}
            className={`${iconButton} ${railVisible ? 'text-ink' : 'text-ink-tertiary'}`}
            aria-label={t('cookMode.toggleIngredientRail')}
          >
            <List size={22} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`${iconButton} text-ink-secondary`}
            aria-label={t('cookMode.close')}
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <div
          role="progressbar"
          aria-label={t('recipes.method')}
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={index + 1}
          aria-valuetext={stepProgress}
          className="flex gap-1.5"
        >
          {steps.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-ink' : 'bg-control-hover'}`}
            />
          ))}
        </div>
        <div className="flex flex-1 flex-col items-center py-10 text-center">
          <div className="flex flex-1 flex-col items-center justify-center">
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.18em] text-ink-secondary">
              {t('cookMode.stepTitle', { number: index + 1 })}
            </p>
            <p className="max-w-3xl font-serif text-cook leading-tight sm:text-cook-wide">
              {step.text}
            </p>
          </div>
          <CookTimers recipe={recipe} step={step} />
          <CookIngredientRail
            recipe={recipe}
            index={index}
            unitSystem={unitSystem}
            showOriginal={showOriginal}
            servingScale={servingScale}
            visible={railVisible}
          />
        </div>
        <footer className="flex items-center justify-between gap-4">
          <button
            type="button"
            aria-disabled={index === 0 || undefined}
            aria-label={t('cookMode.previousStep')}
            onClick={() => go(index - 1)}
            className={`grid h-14 w-14 cursor-pointer place-items-center rounded-full bg-control-hover/70 text-ink-body aria-disabled:cursor-not-allowed aria-disabled:opacity-35 ${FOCUS_RING}`}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <p className="text-subtitle font-semibold">{stepProgress}</p>
          <button
            type="button"
            aria-disabled={index === steps.length - 1 || undefined}
            aria-label={t('cookMode.nextStep')}
            onClick={() => go(index + 1)}
            className={`grid h-14 w-14 cursor-pointer place-items-center rounded-full bg-ink text-ink-inverse aria-disabled:cursor-not-allowed aria-disabled:opacity-35 ${FOCUS_RING}`}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </footer>
      </div>
    </div>
  )
}

export default CookMode
