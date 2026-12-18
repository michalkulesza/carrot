import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEY = 'prompted-blocked-imports:v1'
const MAX_IDS = 100

/** Blocked imports whose "open in Safari" sheet has already appeared by itself. */
export const readPromptedImportIds = async (): Promise<string[]> => {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export const savePromptedImportIds = (ids: string[]): Promise<void> =>
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(-MAX_IDS))).catch(() => {})
