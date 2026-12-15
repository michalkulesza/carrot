import type { TFunction } from 'i18next'
import { ApiError, getRateLimitMessage } from '@carrot/shared/api/errors'

const ERROR_KEYS: Record<string, string> = {
  CURRENT_PASSWORD_REQUIRED: 'settingsPage.errors.currentPasswordRequired',
  CURRENT_PASSWORD_INVALID: 'settingsPage.errors.currentPasswordInvalid',
  ACCOUNT_CODE_INVALID: 'auth.codeInvalid',
  ACCOUNT_CODE_EXPIRED: 'auth.codeExpired',
  ACCOUNT_CODE_TOO_MANY_ATTEMPTS: 'auth.codeTooManyAttempts',
  EMAIL_UNAVAILABLE: 'settingsPage.errors.emailUnavailable',
  EMAIL_UNCHANGED: 'settingsPage.errors.emailUnchanged',
  PASSWORD_TOO_SHORT: 'auth.passwordTooShort',
  PASSWORD_UNCHANGED: 'settingsPage.errors.passwordUnchanged',
  LAST_SIGN_IN_METHOD: 'settingsPage.errors.lastSignInMethod',
  SHOWCASE_ACCOUNT_PROTECTED: 'settingsPage.errors.showcaseProtected',
}

/** A friendly, translated message for an account endpoint failure. */
export const accountErrorMessage = (error: unknown, t: TFunction): string => {
  const rateLimit = getRateLimitMessage(error)
  if (rateLimit) return t(rateLimit.key, rateLimit.params)

  if (error instanceof ApiError) {
    // FastAPI's own validation failure (a malformed email) is a 422 with no machine code.
    if (error.status === 422) return t('auth.emailInvalid')

    const key = ERROR_KEYS[error.message]
    if (key) return t(key)
  }

  return t('common.somethingWentWrong')
}
