const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000

export interface SessionRenewerDeps {
  getToken: () => string | null
  renewSession: () => Promise<string | null>
  replaceToken: (current: string, next: string) => Promise<boolean>
  now?: () => number
  checkIntervalMs?: number
}

export const createSessionRenewer = ({
  getToken,
  renewSession,
  replaceToken,
  now = Date.now,
  checkIntervalMs = TWELVE_HOURS_MS,
}: SessionRenewerDeps) => {
  let inFlight: Promise<void> | null = null
  let lastChecked: { token: string; at: number } | null = null

  const run = async (): Promise<void> => {
    const token = getToken()
    if (!token) return
    if (lastChecked?.token === token && now() - lastChecked.at < checkIntervalMs) return

    try {
      const next = await renewSession()
      if (next) await replaceToken(token, next)
      lastChecked = { token: next ?? token, at: now() }
    } catch {
      // The current token stays valid; the next foreground tries again.
    }
  }

  const renew = (): Promise<void> => {
    inFlight ??= run().finally(() => {
      inFlight = null
    })

    return inFlight
  }

  return { renew }
}
