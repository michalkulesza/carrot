import type { TFunction } from 'i18next'
import { errorMessage } from '@carrot/shared/api/errorMessage'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const normalizeEmail = (value: string): string => value.trim().toLowerCase()

export const isValidEmail = (value: string): boolean => EMAIL_PATTERN.test(normalizeEmail(value))

/** "Too many attempts, try again in N" for a 429, otherwise the error's own message or the fallback. */
export const authErrorMessage = (error: unknown, t: TFunction, fallbackKey: string): string => {
  return errorMessage(error, t, fallbackKey)
}
