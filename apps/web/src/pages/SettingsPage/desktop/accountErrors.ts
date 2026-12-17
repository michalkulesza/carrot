import type { TFunction } from 'i18next'
import { ApiError, getRateLimitMessage } from '@carrot/shared/api/errors'

/** The form field an account failure belongs to, when the server code says which. */
export type AccountErrorField =
  | 'currentPassword'
  | 'newPassword'
  | 'code'
  | 'email'

export interface AccountFailure {
  message: string
  field: AccountErrorField | null
}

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
  GOOGLE_EMAIL_MISMATCH: 'settingsPage.errors.googleEmailMismatch',
  GOOGLE_TOKEN_INVALID: 'auth.googleSignInError',
  SHOWCASE_ACCOUNT_PROTECTED: 'settingsPage.errors.showcaseProtected',
}

const ERROR_FIELDS: Record<string, AccountErrorField> = {
  CURRENT_PASSWORD_REQUIRED: 'currentPassword',
  CURRENT_PASSWORD_INVALID: 'currentPassword',
  ACCOUNT_CODE_INVALID: 'code',
  ACCOUNT_CODE_EXPIRED: 'code',
  ACCOUNT_CODE_TOO_MANY_ATTEMPTS: 'code',
  EMAIL_UNAVAILABLE: 'email',
  EMAIL_UNCHANGED: 'email',
  PASSWORD_TOO_SHORT: 'newPassword',
  PASSWORD_UNCHANGED: 'newPassword',
}

/** A friendly, translated message for an account endpoint failure, and the field it belongs to. */
export const accountFailure = (
  error: unknown,
  t: TFunction
): AccountFailure => {
  const rateLimit = getRateLimitMessage(error)
  if (rateLimit)
    return { message: t(rateLimit.key, rateLimit.params), field: null }

  if (error instanceof ApiError) {
    // FastAPI's own validation failure (a malformed email) is a 422 with no machine code.
    if (error.status === 422)
      return { message: t('auth.emailInvalid'), field: 'email' }

    const key = ERROR_KEYS[error.message]
    if (key)
      return { message: t(key), field: ERROR_FIELDS[error.message] ?? null }
  }

  return { message: t('common.somethingWentWrong'), field: null }
}

/** A friendly, translated message for an account endpoint failure. */
export const accountErrorMessage = (error: unknown, t: TFunction): string =>
  accountFailure(error, t).message

/** The message to show beside `field`, or null when the failure belongs elsewhere. */
export const fieldErrorFor = (
  failure: AccountFailure | null,
  field: AccountErrorField
): string | null => (failure?.field === field ? failure.message : null)

/**
 * The message for the form-level alert: failures with no field, and failures whose field is not
 * on screen (so the same message never shows twice, and is never lost).
 */
export const generalErrorFor = (
  failure: AccountFailure | null,
  visibleFields: readonly AccountErrorField[]
): string | null =>
  failure && !(failure.field && visibleFields.includes(failure.field))
    ? failure.message
    : null
