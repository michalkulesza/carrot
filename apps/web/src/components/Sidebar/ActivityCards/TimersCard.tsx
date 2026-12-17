import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'react-feather'
import { analytics } from '@carrot/shared/analytics'
import {
  formatCountdown,
  getRemainingSeconds,
  useTimers,
  type TimerEntry,
} from '../../../context/useTimers'
import { useNow } from '../../../hooks/useNow'
import { useRouteNavigation } from '../../../routing/useRouteNavigation'
import { FOCUS_RING, HOVER_WASH } from '../styles'
import ActivityCard from './ActivityCard'
import FoldedActivityButton from './FoldedActivityButton'
import TimerRing from './TimerRing'

interface TimersCardProps {
  folded: boolean
}

const TimersCard = ({ folded }: TimersCardProps) => {
  const { t } = useTranslation()
  const { timers } = useTimers()
  const { openRecipe } = useRouteNavigation()

  const entries = useMemo(
    () => [...timers.values()].filter((timer) => timer.status !== 'done'),
    [timers]
  )
  const runningCount = entries.filter((x) => x.status === 'running').length
  useNow(runningCount > 0)

  // Opens Recipe details at the step (view) or cook mode on the step (cook).
  // openRecipe ignores repeated calls fired in the same frame or to the same target.
  const openTimer = useCallback(
    (timer: TimerEntry) => {
      analytics.track('sidebar_timer_opened', { origin: timer.origin })
      openRecipe(timer.recipeId, {
        step: {
          componentIndex: timer.componentIndex,
          stepIndex: timer.stepIndex,
        },
        cook: timer.origin === 'cook',
      })
    },
    [openRecipe]
  )

  if (entries.length === 0) return null

  const summary = t('activity.running', { count: runningCount })

  if (folded) {
    const soonest = [...entries].sort(
      (a, b) => getRemainingSeconds(a) - getRemainingSeconds(b)
    )[0]
    if (!soonest) return null

    return (
      <FoldedActivityButton
        label={`${t('activity.timers')}: ${summary}`}
        count={entries.length}
        Icon={Clock}
        onClick={() => openTimer(soonest)}
      />
    )
  }

  return (
    <ActivityCard title={t('activity.timers')} summary={summary}>
      <ul className="flex flex-col">
        {entries.map((timer) => {
          const remaining = getRemainingSeconds(timer)
          const paused = timer.status === 'paused'

          return (
            <li key={timer.id}>
              <button
                type="button"
                onClick={() => openTimer(timer)}
                aria-label={t('activity.openTimer', {
                  name: timer.recipeTitle,
                  time: formatCountdown(remaining),
                })}
                className={`flex w-full items-center gap-2.5 rounded-lg px-1 py-1.5 text-left ${HOVER_WASH} ${FOCUS_RING}`}
              >
                <TimerRing
                  fraction={remaining / Math.max(1, timer.totalSeconds)}
                  paused={paused}
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                  {timer.recipeTitle}
                </span>
                <span
                  className={`text-sm font-semibold tabular-nums ${paused ? 'text-ink-tertiary' : 'text-action-ink'}`}
                >
                  {formatCountdown(remaining)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </ActivityCard>
  )
}

export default TimersCard
