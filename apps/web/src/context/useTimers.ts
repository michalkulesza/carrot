import { createContext, useContext } from 'react'
import {
  formatCountdown,
  formatDurationLabel,
  parseDurationMatch,
  parseDurationSeconds,
  type DurationMatch,
} from '@carrot/shared/utils/timerUtils'

export {
  formatCountdown,
  formatDurationLabel,
  parseDurationMatch,
  parseDurationSeconds,
  type DurationMatch,
}

export type TimerOrigin = 'view' | 'cook'

export interface TimerEntry {
  id: string
  recipeId: string
  recipeTitle: string
  componentIndex: number
  stepIndex: number
  stepText: string
  /** Where the timer was started: Recipe details ('view') or cook mode ('cook'). */
  origin: TimerOrigin
  totalSeconds: number
  remainingAtStart: number
  startedAt: number | null
  status: 'running' | 'paused' | 'done'
}

export interface ResumeInfo {
  interrupted: TimerEntry[]
  expired: TimerEntry[]
}

export interface TimerStateValue {
  timers: Map<string, TimerEntry>
  resumeInfo: ResumeInfo | null
  expiredQueue: TimerEntry[]
  hasRunningTimers: boolean
  wakeLockTimersEnabled: boolean
}

export interface TimerActionsValue {
  setWakeLockTimersEnabled: (v: boolean) => void
  startTimer: (
    params: Omit<TimerEntry, 'remainingAtStart' | 'startedAt' | 'status'>
  ) => void
  pauseTimer: (id: string) => void
  resumeTimer: (id: string) => void
  cancelTimer: (id: string) => void
  confirmResume: () => void
  confirmClear: () => void
  dismissExpired: () => void
}

export const TimerStateContext = createContext<TimerStateValue | null>(null)
export const TimerActionsContext = createContext<TimerActionsValue | null>(null)

/** Stable action callbacks only; never re-renders on timer changes. */
export const useTimerActions = () => {
  const ctx = useContext(TimerActionsContext)
  if (!ctx) throw new Error('useTimerActions must be used within TimerProvider')

  return ctx
}

/** Timer state, updated only on status changes (not every second). Use `useNow` for countdowns. */
export const useTimerState = () => {
  const ctx = useContext(TimerStateContext)
  if (!ctx) throw new Error('useTimerState must be used within TimerProvider')

  return ctx
}

export const useTimers = () => ({ ...useTimerState(), ...useTimerActions() })

export const getRemainingSeconds = (t: TimerEntry): number => {
  if (t.status !== 'running' || t.startedAt === null) return t.remainingAtStart

  return Math.max(
    0,
    t.remainingAtStart - Math.floor((Date.now() - t.startedAt) / 1000)
  )
}
