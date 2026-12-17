import { Clock, Play } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { parseDurationMatches } from '@carrot/shared/utils/timerUtils'
import {
  getRemainingSeconds,
  formatCountdown,
  formatDurationLabel,
  useTimers,
} from '../../context/useTimers'
import { useNow } from '../../hooks/useNow'
import { FOCUS_RING } from '../../utils/focusRing'
import type { CookStep } from './useCookSteps'

interface CookTimersProps {
  recipe: RecipeOut
  step: CookStep
}

/** One start / pause / resume button for each duration written in the step ("simmer 10 minutes"). */
const CookTimers = ({ recipe, step }: CookTimersProps) => {
  const { t, i18n } = useTranslation()
  const { timers, startTimer, pauseTimer, resumeTimer } = useTimers()
  useNow([...timers.values()].some((x) => x.status === 'running'))
  const durations = parseDurationMatches(step.text)
  if (durations.length === 0) return null

  const timerId = (durationIndex: number) =>
    `${recipe.id}-c${step.componentIndex}-s${step.stepIndex}-d${durationIndex}`

  return (
    <div className="mt-7 flex w-full max-w-2xl flex-wrap items-start justify-center gap-2">
      {durations.map((duration, durationIndex) => {
        const id = timerId(durationIndex)
        const timer = timers.get(id)
        const remaining = timer ? getRemainingSeconds(timer) : duration.seconds
        const running = timer?.status === 'running'
        const done = timer?.status === 'done' || remaining === 0

        return (
          <button
            key={id}
            type="button"
            aria-disabled={done || undefined}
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
            className={`flex-shrink-0 rounded-2xl border border-line bg-surface-raised/80 p-3 text-left shadow-sm transition hover:scale-[1.01] motion-reduce:transition-none motion-reduce:hover:scale-100 ${FOCUS_RING}`}
          >
            <span className="flex items-center gap-1 text-xs font-medium text-ink-secondary">
              <Clock size={11} aria-hidden="true" />{' '}
              {done
                ? t('cookMode.timerDone')
                : timer
                  ? running
                    ? t('cookMode.tapToPause')
                    : t('cookMode.timerPaused')
                  : t('a11y.recipe.readyToStart')}
            </span>
            <span className="mt-1 block font-serif text-cook tabular-nums">
              {timer
                ? formatCountdown(remaining)
                : formatDurationLabel(duration.seconds, i18n.language)}
            </span>
            {!timer && (
              <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-action-ink">
                <Play size={10} aria-hidden="true" />{' '}
                {t('a11y.recipe.startTimer')}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default CookTimers
