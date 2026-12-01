export const CODE_LENGTH = 6
export const RESEND_COOLDOWN_SECONDS = 60
export const ERROR_SHAKE_CLEAR_MS = 500

const ERROR_KEYS: Record<string, string> = {
  SIGNUP_CODE_EXPIRED: 'auth.codeExpired',
  SIGNUP_CODE_TOO_MANY_ATTEMPTS: 'auth.codeTooManyAttempts',
}

export const verifyErrorKey = (message: string): string => ERROR_KEYS[message] ?? 'onboarding.verify.error'

export const formatCooldown = (seconds: number): string => `0:${String(seconds).padStart(2, '0')}`
