import { useEffect } from 'react'

/**
 * Holds a screen wake lock while `enabled`. The browser drops the lock when
 * the tab is hidden, so it is re-requested whenever the tab becomes visible
 * again (or if the lock is released for any other reason while still wanted).
 */
export const useWakeLock = (enabled: boolean) => {
  useEffect(() => {
    if (!enabled || !navigator.wakeLock) return

    let cancelled = false
    let sentinel: WakeLockSentinel | null = null
    let requesting = false

    const request = async () => {
      if (cancelled || requesting || sentinel) return
      if (document.visibilityState !== 'visible') return
      requesting = true
      try {
        const acquired = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void acquired.release().catch(() => undefined)

          return
        }
        sentinel = acquired
        acquired.addEventListener('release', () => {
          if (sentinel === acquired) sentinel = null
        })
      } catch {
        // Denied (battery saver, unsupported context) — retried on next visibility change.
      } finally {
        requesting = false
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void request()
    }

    void request()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      void sentinel?.release().catch(() => undefined)
      sentinel = null
    }
  }, [enabled])
}
