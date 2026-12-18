import AsyncStorage from '@react-native-async-storage/async-storage'
import type { AuthUser } from '@carrot/shared/types'

const STORAGE_KEY = 'auth:lastUser:v1'

const isAuthUser = (value: unknown): value is AuthUser => {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>

  return typeof candidate.id === 'string' && typeof candidate.email === 'string'
}

// Shown while the server can't be reached at launch; best-effort, so a storage failure never blocks sign-in.
export const readLastUser = async (): Promise<AuthUser | null> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)

    return isAuthUser(parsed) ? parsed : null
  } catch {
    return null
  }
}

export const writeLastUser = async (user: AuthUser): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(user))
  } catch {}
}

export const clearLastUser = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY)
  } catch {}
}
