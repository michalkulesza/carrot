import type { AnalyticsEventName, AnalyticsEvents, AnalyticsProfile } from './catalog'

export type AnalyticsProps = Record<string, string | number | boolean>

export interface AnalyticsAdapter {
  track: (event: string, props: AnalyticsProps) => void
  identify: (userId: string) => void
  reset: () => void
  setConsent: (granted: boolean) => void
  setProfile: (props: AnalyticsProps) => void
}

type ConsentState = 'unknown' | 'granted' | 'denied'

const MAX_PENDING_EVENTS = 50

let adapter: AnalyticsAdapter | null = null
let consent: ConsentState = 'unknown'
let userId: string | null = null
let profile: AnalyticsProps | null = null
let pending: { event: string; props: AnalyticsProps }[] = []
const consentListeners = new Set<(granted: boolean) => void>()

const notifyConsent = () => {
  for (const listener of consentListeners) listener(consent === 'granted')
}

export const isAnalyticsConsentGranted = () => consent === 'granted'

/** Subscribes to consent changes (granted/revoked/reset); returns an unsubscribe function. */
export const subscribeAnalyticsConsent = (listener: (granted: boolean) => void) => {
  consentListeners.add(listener)

  return () => {
    consentListeners.delete(listener)
  }
}

export const sanitizeProps = (props: object | undefined): AnalyticsProps => {
  const clean: AnalyticsProps = {}
  if (!props) return clean

  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === '') continue
    if (typeof value === 'number' && !Number.isFinite(value)) continue
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue
    clean[key] = value
  }

  return clean
}

const safely = (action: (target: AnalyticsAdapter) => void) => {
  if (!adapter) return
  try {
    action(adapter)
  } catch {
    // analytics must never break the app
  }
}

const sendIdentity = () => {
  if (userId) safely((target) => target.identify(userId as string))
  if (userId && profile) safely((target) => target.setProfile(profile as AnalyticsProps))
}

const flushPending = () => {
  const events = pending
  pending = []
  for (const { event, props } of events) safely((target) => target.track(event, props))
}

export const registerAnalyticsAdapter = (next: AnalyticsAdapter | null) => {
  adapter = next
  if (next && consent === 'granted') {
    safely((target) => target.setConsent(true))
    sendIdentity()
    flushPending()
  }
}

export const analytics = {
  track: <E extends AnalyticsEventName>(event: E, props: AnalyticsEvents[E]) => {
    const clean = sanitizeProps(props)

    if (consent === 'granted') {
      safely((target) => target.track(event, clean))
      return
    }
    if (consent === 'unknown' && pending.length < MAX_PENDING_EVENTS) pending.push({ event, props: clean })
  },

  identify: (id: string) => {
    userId = id
    if (consent === 'granted') safely((target) => target.identify(id))
  },

  setProfile: (props: AnalyticsProfile) => {
    profile = sanitizeProps(props)
    if (consent === 'granted' && userId) safely((target) => target.setProfile(profile as AnalyticsProps))
  },

  setConsent: (granted: boolean) => {
    const next: ConsentState = granted ? 'granted' : 'denied'
    if (next === consent) return
    consent = next
    notifyConsent()

    safely((target) => target.setConsent(granted))
    if (granted) {
      sendIdentity()
      flushPending()
      return
    }
    pending = []
  },

  reset: () => {
    userId = null
    profile = null
    pending = []
    const wasGranted = consent === 'granted'
    consent = 'unknown'
    if (wasGranted) notifyConsent()
    safely((target) => {
      target.reset()
      target.setConsent(false)
    })
  },
}
