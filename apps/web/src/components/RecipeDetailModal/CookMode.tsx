import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Play,
  Repeat,
  X,
} from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { getIngredientQuantityCount } from '@carrot/shared/utils/ingredientUtils'
import { hasIngredientConversions } from '@carrot/shared/utils/unitConversions'
import { parseDurationMatches } from '@carrot/shared/utils/timerUtils'
import {
  getRemainingSeconds,
  formatCountdown,
  formatDurationLabel,
  useTimers,
} from '../../context/TimerContext'
import {
  buildIngredientRailRows,
  RAIL_VISIBLE_STORAGE_KEY,
  resolveRailTargets,
} from './helpers'
import {
  chooseCookStartIndex,
  findCookStepIndex,
  type StepRequest,
} from './cookStart'
import ConversionLegend from './ConversionLegend'
import ConversionMarker from './ConversionMarker'

interface CookStep {
  componentIndex: number
  stepIndex: number
  text: string
}

const sessionKey = (recipeId: string) => `cook-mode:${recipeId}`

const RAIL_ROW_H = 34
const RAIL_VISIBLE_ROWS = 5
const RAIL_HEIGHT = RAIL_ROW_H * RAIL_VISIBLE_ROWS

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
  const steps = useMemo<CookStep[]>(
    () =>
      recipe.components.flatMap((component, componentIndex) =>
        component.steps.map((text, stepIndex) => ({
          componentIndex,
          stepIndex,
          text,
        }))
      ),
    [recipe]
  )
  const railRows = useMemo(
    () =>
      buildIngredientRailRows(
        recipe.components,
        unitSystem,
        showOriginal,
        servingScale,
        (unit, qty) =>
          t(`units.${unit}`, {
            count:
              ['cl', 'piece', 'sprig', 'leaf', 'sheet'].includes(unit) && qty
                ? getIngredientQuantityCount(qty)
                : 1,
            defaultValue: unit,
          })
      ),
    [recipe.components, unitSystem, showOriginal, servingScale, t]
  )
  const showLegend =
    !showOriginal && hasIngredientConversions(recipe.components, unitSystem)
  const unitsToggleLabel = t(
    showOriginal ? 'conversion.showConverted' : 'conversion.showOriginal'
  )
  const railTargets = useMemo(
    () => resolveRailTargets(recipe.components),
    [recipe.components]
  )
  const railRef = useRef<HTMLDivElement>(null)
  const initial = useMemo(() => {
    try {
      return JSON.parse(
        localStorage.getItem(sessionKey(recipe.id)) ?? '{}'
      ) as { index?: number }
    } catch {
      return {}
    }
  }, [recipe.id])
  const [index, setIndex] = useState(() =>
    chooseCookStartIndex(steps, stepRequest, initial.index)
  )
  // Jump when a step is requested while cook mode is already open.
  useEffect(() => {
    if (!stepRequest) return
    const requested = findCookStepIndex(steps, stepRequest)
    if (requested >= 0) setIndex(requested)
    onStepHandled?.()
  }, [stepRequest, steps, onStepHandled])
  const [railVisible, setRailVisible] = useState(
    () => localStorage.getItem(RAIL_VISIBLE_STORAGE_KEY) !== '0'
  )
  const touchStart = useRef<number | null>(null)
  const { timers, startTimer, pauseTimer, resumeTimer } = useTimers()
  const step = steps[index]
  const durations = useMemo(
    () => (step ? parseDurationMatches(step.text) : []),
    [step]
  )

  useEffect(() => {
    localStorage.setItem(sessionKey(recipe.id), JSON.stringify({ index }))
  }, [recipe.id, index])
  useEffect(() => {
    const target = railTargets[index] ?? 0
    const container = railRef.current
    if (!container || railRows.length === 0) return
    const centeredTop = target * RAIL_ROW_H - RAIL_HEIGHT / 2 + RAIL_ROW_H / 2
    container.scrollTo({
      top: Math.max(0, centeredTop),
      behavior: 'smooth',
    })
  }, [index, railTargets, railRows.length])
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      )
        return
      if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1))
      if (event.key === 'ArrowRight')
        setIndex((value) => Math.min(steps.length - 1, value + 1))
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', keydown)

    return () => window.removeEventListener('keydown', keydown)
  }, [onClose, steps.length])
  useEffect(() => {
    let sentinel: WakeLockSentinel | null = null
    let stale = false
    navigator.wakeLock
      ?.request('screen')
      .then((value) => {
        if (stale) void value.release()
        else sentinel = value
      })
      .catch(() => {})

    return () => {
      stale = true
      void sentinel?.release()
    }
  }, [])

  if (!step) return null
  const go = (next: number) =>
    setIndex(Math.max(0, Math.min(steps.length - 1, next)))
  const timerId = (durationIndex: number) =>
    `${recipe.id}-c${step.componentIndex}-s${step.stepIndex}-d${durationIndex}`
  const toggleRail = () => {
    setRailVisible((current) => {
      const next = !current
      localStorage.setItem(RAIL_VISIBLE_STORAGE_KEY, next ? '1' : '0')

      return next
    })
  }

  return (
    <div
      className="fixed inset-0 z-[100] select-none overflow-y-auto bg-surface-card text-ink"
      onTouchStart={(e) => {
        touchStart.current = e.touches[0].clientX
      }}
      onTouchEnd={(e) => {
        if (touchStart.current === null) return
        const delta = e.changedTouches[0].clientX - touchStart.current
        if (Math.abs(delta) > 70) go(index + (delta < 0 ? 1 : -1))
        touchStart.current = null
      }}
    >
      <div className="mx-auto flex min-h-full max-w-4xl flex-col px-5 pb-8 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-10">
        <header className="flex items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate font-serif text-xl font-semibold tracking-tight sm:text-2xl">
            {recipe.title}
          </h1>
          {unitSystem !== 'original' && (
            <button
              type="button"
              onClick={onToggleShowOriginal}
              className="rounded-full p-3 text-ink-secondary hover:bg-control"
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
            className={`rounded-full p-3 hover:bg-control ${railVisible ? 'text-ink' : 'text-ink-tertiary'}`}
            aria-label={t('cookMode.toggleIngredientRail')}
          >
            <List size={22} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-3 text-ink-secondary hover:bg-control"
            aria-label="Close cook mode"
          >
            <X />
          </button>
        </header>
        <div
          className="flex gap-1.5"
          aria-label={`Step ${index + 1} of ${steps.length}`}
        >
          {steps.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-ink' : 'bg-ink-tertiary'}`}
            />
          ))}
        </div>
        <main className="flex flex-1 flex-col items-center py-10 text-center">
          <div className="flex flex-1 flex-col items-center justify-center">
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.18em] text-ink-secondary">
              Step {index + 1}
            </p>
            <p className="max-w-3xl font-serif text-4xl leading-tight sm:text-6xl">
              {step.text}
            </p>
          </div>
          {durations.length > 0 && (
            <div className="mt-7 flex w-full max-w-2xl flex-wrap items-start justify-center gap-2">
              {durations.map((duration, durationIndex) => {
                const id = timerId(durationIndex)
                const timer = timers.get(id)
                const remaining = timer
                  ? getRemainingSeconds(timer)
                  : duration.seconds
                const running = timer?.status === 'running'
                const done = timer?.status === 'done' || remaining === 0

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      !timer
                        ? startTimer({
                            id,
                            recipeId: recipe.id,
                            recipeTitle: recipe.title,
                            componentIndex: step.componentIndex,
                            stepIndex: step.stepIndex,
                            stepText: step.text,
                            origin: 'cook',
                            totalSeconds: duration.seconds,
                          })
                        : !done && (running ? pauseTimer(id) : resumeTimer(id))
                    }
                    className="flex-shrink-0 rounded-2xl border border-line bg-surface-raised/80 p-3 text-left shadow-sm transition hover:scale-[1.01]"
                  >
                    <span className="flex items-center gap-1 text-xs font-medium text-ink-secondary">
                      <Clock size={11} />{' '}
                      {done
                        ? 'Done'
                        : timer
                          ? running
                            ? 'Tap to pause'
                            : 'Tap to resume'
                          : 'Ready to start'}
                    </span>
                    <span className="mt-1 block font-serif text-4xl tabular-nums">
                      {timer
                        ? formatCountdown(remaining)
                        : formatDurationLabel(duration.seconds)}
                    </span>
                    {!timer && (
                      <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-action-ink">
                        <Play size={10} /> Start timer
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
          {railVisible && showLegend && (
            <ConversionLegend unitSystem={unitSystem} className="mt-6 -mb-3" />
          )}
          {railVisible && railRows.length > 0 && (
            <div
              ref={railRef}
              className="relative mt-6 mb-3 w-full max-w-md overflow-y-auto rounded-2xl border border-line-strong/40 px-3.5"
              style={{
                height: RAIL_HEIGHT,
                maskImage:
                  'linear-gradient(to bottom, transparent, black 26px, black calc(100% - 26px), transparent)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, transparent, black 26px, black calc(100% - 26px), transparent)',
              }}
            >
              {railRows.map((row) =>
                row.kind === 'header' ? (
                  <div
                    key={row.key}
                    className="flex items-center truncate text-xs font-semibold uppercase tracking-wide text-ink-secondary"
                    style={{ height: RAIL_ROW_H }}
                  >
                    {row.text}
                  </div>
                ) : (
                  <div
                    key={row.key}
                    className="flex items-center truncate text-base text-ink"
                    style={{ height: RAIL_ROW_H }}
                  >
                    {row.conversion ? (
                      <>
                        <ConversionMarker
                          conversion={row.conversion}
                          unitSystem={unitSystem}
                          showOriginal={showOriginal}
                          servingScale={servingScale}
                          amount={row.amount}
                          name={row.name}
                          className="shrink-0"
                        />
                        <span className="ml-1.5 truncate">{row.name}</span>
                      </>
                    ) : (
                      row.text
                    )}
                  </div>
                )
              )}
            </div>
          )}
        </main>
        <footer className="flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => go(index - 1)}
            className="grid h-14 w-14 cursor-pointer place-items-center rounded-full bg-control-hover/70 text-ink-body disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft />
          </button>
          <p className="text-lg font-semibold">
            {index + 1} of {steps.length}
          </p>
          <button
            type="button"
            disabled={index === steps.length - 1}
            onClick={() => go(index + 1)}
            className="grid h-14 w-14 cursor-pointer place-items-center rounded-full bg-ink text-ink-inverse disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight />
          </button>
        </footer>
      </div>
    </div>
  )
}

export default CookMode
