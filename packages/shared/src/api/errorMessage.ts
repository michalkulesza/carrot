import { ApiError, NetworkError, TimeoutError, getRateLimitMessage } from "./errors";

type Translate = (key: string, params?: Record<string, unknown>) => string;

/** Stable server error codes (and the English `detail` strings the API still sends) → translation keys. */
export const ERROR_CODE_KEYS: Record<string, string> = {
  LOGIN_BAD_CREDENTIALS: "auth.invalidCredentials",
  LOGIN_USER_NOT_VERIFIED: "auth.notVerifiedError",
  REGISTER_USER_ALREADY_EXISTS: "errors.emailTaken",
  EMAIL_UNAVAILABLE: "errors.emailTaken",
  SIGNUP_CODE_INVALID: "auth.codeInvalid",
  SIGNUP_TOKEN_INVALID: "auth.codeExpired",
  SIGNUP_CODE_TOO_MANY_ATTEMPTS: "auth.codeTooManyAttempts",
  ACCOUNT_CODE_INVALID: "auth.codeInvalid",
  ACCOUNT_CODE_TOO_MANY_ATTEMPTS: "auth.codeTooManyAttempts",
  "Invalid or expired code": "auth.invalidCode",
  GOOGLE_TOKEN_INVALID: "auth.googleSignInError",
  GOOGLE_DISCONNECTED: "errors.googleDisconnected",
  APPLE_TOKEN_INVALID: "auth.appleSignInError",
  APPLE_EMAIL_MISSING: "auth.appleEmailMissing",
  APPLE_PENDING_INVALID: "auth.appleChoice.expired",
  APPLE_LINKED_ELSEWHERE: "auth.appleLink.linkedElsewhere",
  APPLE_ALREADY_CONNECTED: "auth.appleLink.alreadyConnected",
  APPLE_REAUTH_REQUIRED: "auth.appleLink.reauthRequired",
  CURRENT_PASSWORD_INVALID: "settingsPage.errors.currentPasswordInvalid",
  ACCOUNT_CODE_EXPIRED: "auth.codeExpired",
  ai_consent_required: "errors.aiConsentRequired",
  "Not authenticated": "errors.notAuthenticated",
  "Recipe not found": "errors.recipeNotFound",
  "Recipe unavailable": "errors.recipeUnavailable",
  "Already a member of this household": "errors.alreadyMember",
  "Household not found": "errors.householdNotFound",
  "Invitation not found": "errors.invitationNotFound",
  "Item not found": "errors.itemNotFound",
  "Entry not found": "errors.itemNotFound",
  "Not a member": "errors.notAMember",
  "Not a member of this household": "errors.notAMember",
  not_a_household_member: "errors.notAMember",
  "Image too large": "common.photoTooLarge",
  "URL not allowed": "common.invalidImageUrl",
  CSV_INVALID: "errors.csvInvalid",
  CSV_INVALID_ROW: "errors.csvInvalidRow",
  CSV_TOO_MANY_ROWS: "errors.csvTooManyRows",
  CSV_TOO_LARGE: "settings.csvTooLarge",
};

/** Translation key for a known API error code, or null. */
export const getErrorCodeKey = (error: unknown): string | null => {
  if (!(error instanceof ApiError)) return null;
  const code = error.code ?? error.message;
  return ERROR_CODE_KEYS[code] ?? null;
};

/**
 * User-facing, translated message for any failure, with an already-translated fallback.
 * Never surfaces raw server text: unknown errors yield `fallbackText`.
 */
export const errorMessageOr = (error: unknown, t: Translate, fallbackText: string): string => {
  const rateLimit = getRateLimitMessage(error);
  if (rateLimit) return t(rateLimit.key, rateLimit.params);
  if (error instanceof TimeoutError) return t("common.requestTimedOut");
  if (error instanceof NetworkError) return t("common.deviceOffline");
  const key = getErrorCodeKey(error);
  return key ? t(key, error instanceof ApiError ? (error.params ?? undefined) : undefined) : fallbackText;
};

/** Like `errorMessageOr`, with the fallback given as a translation key. */
export const errorMessage = (error: unknown, t: Translate, fallbackKey: string): string =>
  errorMessageOr(error, t, t(fallbackKey));
