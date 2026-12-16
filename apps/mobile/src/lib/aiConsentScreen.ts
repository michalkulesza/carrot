import { router } from 'expo-router'
import { isAiConsentRequiredError } from '@carrot/shared/api/errors'

// Several callers can ask for the screen in the same tick (a 403 for each queued share, a tapped action and the root gate).
const REOPEN_GUARD_MS = 1000

let isScreenOpen = false
let lastRequestedAt = 0

export const setAiConsentScreenOpen = (open: boolean): void => {
  isScreenOpen = open
}

export const requestAiConsentScreen = (): void => {
  const now = Date.now()
  if (isScreenOpen || now - lastRequestedAt < REOPEN_GUARD_MS) return

  lastRequestedAt = now
  router.push('/ai-consent')
}

/** Opens the consent screen when the API refused a request for lack of consent; returns whether it was that error. */
export const handleAiConsentError = (error: unknown): boolean => {
  if (!isAiConsentRequiredError(error)) return false

  requestAiConsentScreen()

  return true
}
