import { useTranslation } from 'react-i18next'
import { useNow } from '../../hooks/useNow'
import {
  useTimers,
  getRemainingSeconds,
  formatCountdown,
  formatDurationLabel,
  type TimerEntry,
} from '../../context/useTimers'
import { FOCUS_RING } from '../../utils/focusRing'

interface StepTimerChipProps {
  timerId: string
  totalSeconds: number
  stepText: string
  recipeId: string
  recipeTitle: string
  componentIndex: number
  stepIndex: number
  popup?: boolean
}

const StepTimerChip = ({
  timerId,
  totalSeconds,
  stepText,
  recipeId,
  recipeTitle,
  componentIndex,
  stepIndex,
  popup = false,
}: StepTimerChipProps) => {
  const { t, i18n } = useTranslation()
  const { timers, startTimer, pauseTimer, resumeTimer } = useTimers()
  const timer: TimerEntry | undefined = timers.get(timerId)
  useNow(timer?.status === 'running')

  const handleStart = () =>
    startTimer({
      id: timerId,
      recipeId,
      recipeTitle,
      componentIndex,
      stepIndex,
      stepText,
      origin: 'view',
      totalSeconds,
    })

  const popupChip = `inline-flex items-center rounded-full bg-action-tint px-2.5 py-1 text-meta font-bold text-action-tint-ink ${FOCUS_RING}`
  const startLabel = t('recipes.startTimerLabel', {
    duration: formatDurationLabel(totalSeconds, i18n.language),
  })

  if (!timer) {
    if (popup)
      return (
        <button type="button" onClick={handleStart} className={popupChip}>
          <span aria-hidden="true">⏱</span> {startLabel}
        </button>
      )

    return (
      <button
        type="button"
        onClick={handleStart}
        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-control hover:bg-allergen hover:text-allergen-ink text-ink-secondary text-xs font-medium transition-colors ${FOCUS_RING}`}
        aria-label={startLabel}
        title={startLabel}
      >
        <span aria-hidden="true">⏱</span>{' '}
        {formatDurationLabel(totalSeconds, i18n.language)}
      </button>
    )
  }

  const remaining = getRemainingSeconds(timer)
  const isRunning = timer.status === 'running'

  // Show done as soon as remaining hits 0, even before the tick confirms status
  if (timer.status === 'done' || remaining === 0) {
    return (
      <span
        className={
          popup
            ? 'inline-flex items-center rounded-full bg-success-tint px-2.5 py-1 text-meta font-bold text-success-ink'
            : 'shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-success-tint text-success-ink text-xs font-medium'
        }
      >
        <span aria-hidden="true">✓</span> {t('cookMode.timerDone')}
      </span>
    )
  }

  const handleToggle = () =>
    isRunning ? pauseTimer(timerId) : resumeTimer(timerId)
  const toggleLabel = `${isRunning ? t('common.pause') : t('common.resume')} ${formatCountdown(remaining)}`

  return (
    <button
      type="button"
      onClick={handleToggle}
      className={`shrink-0 inline-flex items-center gap-1 transition-colors ${FOCUS_RING} ${
        popup
          ? 'rounded-full px-2.5 py-1 text-meta font-bold ' +
            (isRunning
              ? 'bg-action-tint text-action-tint-ink'
              : 'bg-action-tint text-action-tint-ink')
          : 'px-2 py-0.5 rounded-md text-xs font-medium font-mono ' +
            (isRunning
              ? 'bg-allergen text-allergen-ink hover:bg-allergen'
              : 'bg-control text-ink-secondary hover:bg-allergen hover:text-allergen-ink')
      }`}
      aria-label={toggleLabel}
      title={isRunning ? t('common.pause') : t('common.resume')}
    >
      <span aria-hidden="true">
        ⏱ {formatCountdown(remaining)} {isRunning ? '⏸' : '▶'}
      </span>
    </button>
  )
}

export default StepTimerChip
