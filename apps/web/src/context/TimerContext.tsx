import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  formatCountdown,
  formatDurationLabel,
  parseDurationMatch,
  parseDurationSeconds,
  type DurationMatch,
} from '@carrot/shared/utils/timerUtils'
import { useWakeLock } from '../hooks/useWakeLock'
import i18n from '../i18n'
import { USER_DATA_CLEARED_EVENT } from '../utils/userStorage'

export {
  formatCountdown,
  formatDurationLabel,
  parseDurationMatch,
  parseDurationSeconds,
  type DurationMatch,
}

const STORAGE_KEY = 'pk-timers'

// Module-level SW registration — set once when the SW becomes active
let _swReg: ServiceWorkerRegistration | null = null
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.ready
    .then((reg) => {
      _swReg = reg
    })
    .catch(() => {})
}

// Ask for notification permission at most once per session, and only while undecided.
let permissionRequested = false
const requestNotificationPermissionOnce = () => {
  if (
    permissionRequested ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'default'
  )
    return

  permissionRequested = true
  void Promise.resolve(Notification.requestPermission()).catch(() => {})
}

const showNotif = async (
  title: string,
  body: string,
  tag: string,
  opts: NotificationOptions & { renotify?: boolean } = {}
) => {
  if (
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  )
    return
  const fullOpts = {
    body,
    tag,
    icon: '/icon-192.png',
    ...opts,
  } as NotificationOptions
  if (_swReg) {
    await _swReg.showNotification(title, fullOpts)
  } else {
    new Notification(title, fullOpts)
  }
}

const closeNotif = (tag: string) => {
  _swReg
    ?.getNotifications({ tag })
    .then((list) => list.forEach((n) => n.close()))
    .catch(() => {})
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

interface TimerStateValue {
  timers: Map<string, TimerEntry>
  resumeInfo: ResumeInfo | null
  expiredQueue: TimerEntry[]
  hasRunningTimers: boolean
  wakeLockTimersEnabled: boolean
}

interface TimerActionsValue {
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

const TimerStateContext = createContext<TimerStateValue | null>(null)
const TimerActionsContext = createContext<TimerActionsValue | null>(null)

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

const fireTimerDone = (t: TimerEntry) => {
  const truncatedStepText =
    t.stepText.length > 80 ? `${t.stepText.slice(0, 77)}…` : t.stepText
  const url = `/recipe/${t.recipeId}?step=${t.componentIndex}-${t.stepIndex}`
  showNotif(
    `✓ ${i18n.t('timers.doneShort')} — ${t.recipeTitle}`,
    truncatedStepText,
    `timer-${t.id}`,
    { renotify: true, data: { url } }
  )
}

const fireTimerStart = (t: TimerEntry) => {
  showNotif(
    `⏱ ${t.recipeTitle}`,
    i18n.t('timers.doneBody', {
      step: t.stepIndex + 1,
      duration: formatDurationLabel(t.totalSeconds),
    }),
    `timer-${t.id}`,
    { silent: true }
  )
}

const saveToStorage = (timers: Map<string, TimerEntry>) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...timers.values()]))
}

const loadFromStorage = (): {
  initialTimers: Map<string, TimerEntry>
  resumeInfo: ResumeInfo | null
} => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { initialTimers: new Map(), resumeInfo: null }
    // Timers saved before `origin` existed were always started from Recipe details.
    const arr: TimerEntry[] = (JSON.parse(raw) as TimerEntry[]).map((t) => ({
      ...t,
      origin: t.origin ?? 'view',
    }))
    const now = Date.now()
    const initialTimers = new Map<string, TimerEntry>()
    const interrupted: TimerEntry[] = []
    const expired: TimerEntry[] = []

    for (const t of arr) {
      if (t.status === 'done') continue
      if (t.status === 'running' && t.startedAt) {
        const elapsed = Math.floor((now - t.startedAt) / 1000)
        const remaining = t.remainingAtStart - elapsed
        if (remaining <= 0) {
          expired.push({
            ...t,
            status: 'done',
            remainingAtStart: 0,
            startedAt: null,
          })
        } else {
          // Keep running — re-anchor to now so the countdown continues immediately
          const running: TimerEntry = {
            ...t,
            status: 'running',
            remainingAtStart: remaining,
            startedAt: Date.now(),
          }
          initialTimers.set(t.id, running)
          interrupted.push(running)
        }
      } else if (t.status === 'paused') {
        initialTimers.set(t.id, t)
        interrupted.push(t)
      }
    }

    const resumeInfo =
      interrupted.length > 0 || expired.length > 0
        ? { interrupted, expired }
        : null

    return { initialTimers, resumeInfo }
  } catch {
    return { initialTimers: new Map(), resumeInfo: null }
  }
}

export const TimerProvider = ({ children }: { children: ReactNode }) => {
  // Parse storage once: loading re-anchors running timers, so a second call would differ.
  const [initial] = useState(loadFromStorage)
  const [timers, setTimers] = useState<Map<string, TimerEntry>>(
    initial.initialTimers
  )
  const [resumeInfo, setResumeInfo] = useState<ResumeInfo | null>(
    initial.resumeInfo
  )
  const [expiredQueue, setExpiredQueue] = useState<TimerEntry[]>([])
  const [wakeLockTimersEnabled, setWakeLockTimersEnabledState] = useState(
    () => localStorage.getItem('wakelock-timers') !== '0'
  )
  // Deduplicates StrictMode's double-invocation of the "done" side-effects per timer id
  const processedDoneRef = useRef<Set<string>>(new Set())
  // Pending "remove finished timer" timeouts, so they can be cleared on unmount, cancel or reset.
  const removalTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  )

  const clearRemovalTimeout = useCallback((id: string) => {
    const handle = removalTimeoutsRef.current.get(id)
    if (handle === undefined) return
    clearTimeout(handle)
    removalTimeoutsRef.current.delete(id)
  }, [])

  const clearAllRemovalTimeouts = useCallback(() => {
    removalTimeoutsRef.current.forEach((handle) => clearTimeout(handle))
    removalTimeoutsRef.current.clear()
  }, [])

  useEffect(() => {
    const removalTimeouts = removalTimeoutsRef.current

    return () => {
      removalTimeouts.forEach((handle) => clearTimeout(handle))
      removalTimeouts.clear()
    }
  }, [])

  const firedExpiredRef = useRef(false)
  useEffect(() => {
    if (firedExpiredRef.current) return
    firedExpiredRef.current = true

    if (resumeInfo?.expired.length) {
      resumeInfo.expired.forEach(fireTimerDone)
      setExpiredQueue(resumeInfo.expired)
    }
  }, [resumeInfo])

  useEffect(() => {
    saveToStorage(timers)
  }, [timers])

  // One central expiry timeout (no per-second state updates): fires at the earliest end time
  // so notifications go out on time even when no timer UI is mounted.
  useEffect(() => {
    let earliestEnd = Infinity
    for (const t of timers.values()) {
      if (t.status !== 'running' || t.startedAt === null) continue
      earliestEnd = Math.min(
        earliestEnd,
        t.startedAt + t.remainingAtStart * 1000
      )
    }
    if (earliestEnd === Infinity) return

    const id = setTimeout(
      () => {
        setTimers((prev) => {
          let changed = false
          const next = new Map(prev)
          for (const [tid, t] of next) {
            if (t.status === 'running' && getRemainingSeconds(t) === 0) {
              next.set(tid, {
                ...t,
                status: 'done',
                remainingAtStart: 0,
                startedAt: null,
              })
              changed = true
            }
          }

          return changed ? next : prev
        })
      },
      Math.max(0, earliestEnd - Date.now())
    )

    return () => clearTimeout(id)
  }, [timers])

  useEffect(() => {
    for (const [id, t] of timers) {
      if (t.status !== 'done' || processedDoneRef.current.has(id)) continue
      processedDoneRef.current.add(id)
      fireTimerDone(t)
      setExpiredQueue((prev) => [...prev, t])
      removalTimeoutsRef.current.set(
        id,
        setTimeout(() => {
          removalTimeoutsRef.current.delete(id)
          setTimers((m) => {
            const n = new Map(m)
            n.delete(id)

            return n
          })
          processedDoneRef.current.delete(id)
        }, 5000)
      )
    }
  }, [timers])

  const hasRunningTimers = useMemo(
    () => [...timers.values()].some((t) => t.status === 'running'),
    [timers]
  )
  useWakeLock(wakeLockTimersEnabled && hasRunningTimers)

  const setWakeLockTimersEnabled = useCallback((v: boolean) => {
    localStorage.setItem('wakelock-timers', v ? '1' : '0')
    setWakeLockTimersEnabledState(v)
  }, [])

  const startTimer = useCallback(
    (params: Omit<TimerEntry, 'remainingAtStart' | 'startedAt' | 'status'>) => {
      requestNotificationPermissionOnce()

      const entry: TimerEntry = {
        ...params,
        remainingAtStart: params.totalSeconds,
        startedAt: Date.now(),
        status: 'running',
      }

      setTimers((prev) => {
        const n = new Map(prev)
        n.set(entry.id, entry)

        return n
      })
      fireTimerStart(entry)
    },
    []
  )

  const pauseTimer = useCallback((id: string) => {
    setTimers((prev) => {
      const t = prev.get(id)
      if (!t || t.status !== 'running') return prev
      const next = new Map(prev)
      next.set(id, {
        ...t,
        status: 'paused',
        remainingAtStart: getRemainingSeconds(t),
        startedAt: null,
      })

      return next
    })
  }, [])

  const resumeTimer = useCallback((id: string) => {
    setTimers((prev) => {
      const t = prev.get(id)
      if (!t || t.status !== 'paused') return prev
      const next = new Map(prev)
      next.set(id, { ...t, status: 'running', startedAt: Date.now() })

      return next
    })
  }, [])

  const cancelTimer = useCallback(
    (id: string) => {
      clearRemovalTimeout(id)
      processedDoneRef.current.delete(id)
      setTimers((prev) => {
        const n = new Map(prev)
        n.delete(id)

        return n
      })
      closeNotif(`timer-${id}`)
    },
    [clearRemovalTimeout]
  )

  const confirmResume = useCallback(() => {
    setResumeInfo(null)
  }, [])

  const confirmClear = useCallback(() => {
    clearAllRemovalTimeouts()
    processedDoneRef.current.clear()
    setTimers(new Map())
    localStorage.removeItem(STORAGE_KEY)
    setResumeInfo(null)
    setExpiredQueue([])
  }, [clearAllRemovalTimeouts])

  // Logout / 401: drop in-memory timers so no notification fires for the previous user.
  useEffect(() => {
    const reset = () => {
      timers.forEach((_, id) => closeNotif(`timer-${id}`))
      clearAllRemovalTimeouts()
      processedDoneRef.current.clear()
      setTimers(new Map())
      setResumeInfo(null)
      setExpiredQueue([])
      setWakeLockTimersEnabledState(true)
    }
    window.addEventListener(USER_DATA_CLEARED_EVENT, reset)

    return () => window.removeEventListener(USER_DATA_CLEARED_EVENT, reset)
  }, [timers, clearAllRemovalTimeouts])

  const dismissExpired = useCallback(() => {
    setExpiredQueue([])
  }, [])

  const stateValue = useMemo<TimerStateValue>(
    () => ({
      timers,
      resumeInfo,
      expiredQueue,
      hasRunningTimers,
      wakeLockTimersEnabled,
    }),
    [timers, resumeInfo, expiredQueue, hasRunningTimers, wakeLockTimersEnabled]
  )

  const actionsValue = useMemo<TimerActionsValue>(
    () => ({
      setWakeLockTimersEnabled,
      startTimer,
      pauseTimer,
      resumeTimer,
      cancelTimer,
      confirmResume,
      confirmClear,
      dismissExpired,
    }),
    [
      setWakeLockTimersEnabled,
      startTimer,
      pauseTimer,
      resumeTimer,
      cancelTimer,
      confirmResume,
      confirmClear,
      dismissExpired,
    ]
  )

  return (
    <TimerActionsContext.Provider value={actionsValue}>
      <TimerStateContext.Provider value={stateValue}>
        {children}
      </TimerStateContext.Provider>
    </TimerActionsContext.Provider>
  )
}
