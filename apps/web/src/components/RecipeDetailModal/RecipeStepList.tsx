import { useTranslation } from 'react-i18next'
import type { SaveComponent } from '@carrot/shared/types'
import {
  getVariantSteps,
  resolveUnitMode,
} from '@carrot/shared/utils/unitConversions'
import { parseDurationMatch } from '../../context/TimerContext'
import { FOCUS_RING } from '../../utils/focusRing'
import { INTERNAL_COMPONENT_NAMES } from './helpers'
import StepTimerChip from './StepTimerChip'

interface RecipeStepListProps {
  components: SaveComponent[]
  unitSystem: string
  showOriginal: boolean
  recipeId: string
  recipeTitle: string
  doneSteps: Set<string>
  onToggleStep: (key: string) => void
  desktop: boolean
}

const RecipeStepList = ({
  components,
  unitSystem,
  showOriginal,
  recipeId,
  recipeTitle,
  doneSteps,
  onToggleStep,
  desktop,
}: RecipeStepListProps) => {
  const { t } = useTranslation()
  const mode = resolveUnitMode(unitSystem, showOriginal)
  const groups = components.map((component, componentIndex) => ({
    componentIndex,
    name: INTERNAL_COMPONENT_NAMES.has(component.name) ? '' : component.name,
    steps: getVariantSteps(component, mode),
  }))
  const total = groups.reduce((sum, group) => sum + group.steps.length, 0)
  if (total === 0) return null
  const done = groups.reduce(
    (sum, group) =>
      sum +
      group.steps.filter((_, i) =>
        doneSteps.has(`${group.componentIndex}-${i}`)
      ).length,
    0
  )

  return (
    <section className={`flex flex-col ${desktop ? 'gap-3' : 'gap-2.5'}`}>
      <div
        className={`flex flex-col gap-2 ${desktop ? 'px-0.5 pb-1 pt-3' : 'pt-1.5'}`}
      >
        <div className="flex items-baseline gap-2">
          <h2 className={`font-extrabold ${desktop ? 'text-lg' : 'text-xl'}`}>
            {t('recipes.method')}
          </h2>
          <span className="text-sm font-semibold text-ink-tertiary">
            {t('recipes.stepsDone', { done, total })}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t('recipes.method')}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-valuetext={t('recipes.stepsDone', { done, total })}
          className="h-1.5 overflow-hidden rounded-full bg-control"
        >
          <div
            className="h-full rounded-full bg-action transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${(done / total) * 100}%` }}
          />
        </div>
      </div>
      {groups.map((group) => (
        <div
          key={group.componentIndex}
          className={`flex flex-col ${desktop ? 'gap-3' : 'gap-2.5'}`}
        >
          {group.name && groups.length > 1 && group.steps.length > 0 && (
            <h3 className="text-sm font-bold text-ink-secondary">
              {group.name}
            </h3>
          )}
          <ol className={`flex flex-col ${desktop ? 'gap-3' : 'gap-2.5'}`}>
            {group.steps.map((step, i) => {
              const key = `${group.componentIndex}-${i}`
              const isDone = doneSteps.has(key)
              const timer = parseDurationMatch(step)

              return (
                <li
                  key={key}
                  id={`timer-step-${group.componentIndex}-${i}`}
                  className={`relative flex rounded-[14px] border transition-colors duration-300 motion-reduce:transition-none ${
                    desktop ? 'gap-4 px-[18px] py-4' : 'gap-3 p-3.5'
                  } ${
                    isDone
                      ? 'border-divider bg-surface-card opacity-60'
                      : 'border-line bg-surface-raised'
                  }`}
                >
                  {/* The checkbox's ::after covers the whole row, so a mouse click anywhere marks the step; the timer sits above it. */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isDone}
                    aria-label={t('a11y.recipe.stepDone', { n: i + 1 })}
                    onClick={() => onToggleStep(key)}
                    className={`flex shrink-0 cursor-pointer items-center justify-center self-start rounded-full font-extrabold after:absolute after:inset-0 after:rounded-[14px] after:content-[''] ${FOCUS_RING} ${
                      desktop
                        ? 'h-[30px] w-[30px] text-sm'
                        : 'h-7 w-7 text-[13px]'
                    } ${isDone ? 'bg-action text-action-foreground' : 'bg-control text-ink-body'}`}
                  >
                    <span aria-hidden="true">{isDone ? '✓' : i + 1}</span>
                  </button>
                  <div className="flex flex-1 flex-col gap-2.5">
                    <span
                      className={`text-base [text-wrap:pretty] ${
                        desktop ? 'leading-[1.55]' : 'leading-[1.5]'
                      } ${isDone ? 'line-through' : ''}`}
                    >
                      {step}
                    </span>
                    {timer && (
                      <div className="relative z-10 flex flex-wrap gap-1.5">
                        <StepTimerChip
                          popup
                          timerId={`${recipeId}-c${group.componentIndex}-s${i}`}
                          totalSeconds={timer.seconds}
                          stepText={step}
                          recipeId={recipeId}
                          recipeTitle={recipeTitle}
                          componentIndex={group.componentIndex}
                          stepIndex={i}
                        />
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      ))}
    </section>
  )
}

export default RecipeStepList
