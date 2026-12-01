const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const normalizeEmail = (value: string): string => value.trim().toLowerCase()

export const isValidEmail = (value: string): boolean => EMAIL_PATTERN.test(normalizeEmail(value))
