// Delays between retries after a failed launch attempt; the last one repeats.
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000]

export type RestoreOutcome =
  | 'no_token'
  | 'signed_in'
  | 'signed_out'
  | 'cached_user'
  | 'load_failed'
  | 'keychain_unavailable'
  | 'superseded'

export interface SessionRestorerDeps<U> {
  // Throws when the keychain can't be read (iOS keeps it locked while the app was started in the background).
  readToken: () => Promise<string | null>
  // The in-memory token used by API requests.
  getToken: () => string | null
  setToken: (token: string) => void
  // Resolves null only for a real 401; network errors, timeouts and 5xx throw.
  loadUser: () => Promise<U | null>
  readCachedUser: () => Promise<U | null>
  // The server confirmed this user (fromCache false), or the last known user is shown while offline.
  onUser: (user: U, fromCache: boolean) => void
  // A real 401: the caller erases the stored session.
  onSignedOut: () => void
  // Awaited before settling, so a half-finished sign-up is restored before the first screen shows.
  onNoToken: () => void | Promise<void>
  // Called whenever an attempt reaches an outcome, so the caller can stop showing a loading state.
  onSettled: (outcome: RestoreOutcome) => void
  schedule?: (callback: () => void, delayMs: number) => () => void
  retryDelaysMs?: readonly number[]
}

const defaultSchedule = (callback: () => void, delayMs: number): (() => void) => {
  const timer = setTimeout(callback, delayMs)

  return () => clearTimeout(timer)
}

export const createSessionRestorer = <U>({
  readToken,
  getToken,
  setToken,
  loadUser,
  readCachedUser,
  onUser,
  onSignedOut,
  onNoToken,
  onSettled,
  schedule = defaultSchedule,
  retryDelaysMs = RETRY_DELAYS_MS,
}: SessionRestorerDeps<U>) => {
  let stopped = false
  let finished = false
  let running: Promise<void> | null = null
  let cancelTimer: (() => void) | null = null
  let failures = 0
  // The in-memory token this restore is responsible for; anything else means the user signed in or out meanwhile.
  // Starts from the current token, so a remounted provider restores its user instead of looking signed out.
  let owned: string | null = getToken()
  let isCachedUserShown = false

  const finish = (outcome: RestoreOutcome) => {
    finished = true
    onSettled(outcome)
  }

  const scheduleRetry = () => {
    const delay = retryDelaysMs[Math.min(failures, retryDelaysMs.length - 1)]
    failures += 1
    cancelTimer = schedule(() => {
      cancelTimer = null
      void retryNow()
    }, delay)
  }

  const handleFailure = async (token: string | null) => {
    if (token === null) {
      onSettled('keychain_unavailable')
    } else {
      const cached = isCachedUserShown ? null : await readCachedUser().catch(() => null)
      if (stopped || getToken() !== token) return finish('superseded')

      if (cached) {
        isCachedUserShown = true
        onUser(cached, true)
      }
      onSettled(isCachedUserShown ? 'cached_user' : 'load_failed')
    }
    scheduleRetry()
  }

  const attempt = async (): Promise<void> => {
    if (getToken() !== owned) return finish('superseded')

    let token = owned
    if (token === null) {
      try {
        token = await readToken()
      } catch {
        return handleFailure(null)
      }
      if (stopped || getToken() !== null) return finish('superseded')

      if (token === null) {
        await onNoToken()

        return finish('no_token')
      }
      setToken(token)
      owned = token
    }

    let user: U | null
    try {
      user = await loadUser()
    } catch {
      if (stopped || getToken() !== token) return finish('superseded')

      return handleFailure(token)
    }

    // A late result for an old token must not touch the current session. A null token is our own 401 handler.
    const current = getToken()
    if (stopped || (current !== token && !(user === null && current === null))) return finish('superseded')

    if (user === null) {
      onSignedOut()

      return finish('signed_out')
    }
    onUser(user, false)
    finish('signed_in')
  }

  function retryNow(): Promise<void> {
    if (stopped || finished) return Promise.resolve()
    if (running) return running

    cancelTimer?.()
    cancelTimer = null
    running = attempt().finally(() => {
      running = null
    })

    return running
  }

  const stop = () => {
    stopped = true
    cancelTimer?.()
    cancelTimer = null
  }

  return { start: retryNow, retryNow, stop }
}
