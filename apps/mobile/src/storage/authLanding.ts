import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEY = 'auth-landing-seen:v1'

export const readLandingSeen = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(STORAGE_KEY)) === '1'
  } catch {
    return false
  }
}

export const writeLandingSeen = async (): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, '1')
  } catch {}
}
