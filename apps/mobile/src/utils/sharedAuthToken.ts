import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import * as Sentry from '@sentry/react-native'
import { SHARED_KEYCHAIN_ACCESS_GROUP } from './appIdentity'

const SHARED_TOKEN_KEY = 'pk_shared_auth_token'
const SHARED_KEYCHAIN_OPTIONS = { accessGroup: SHARED_KEYCHAIN_ACCESS_GROUP }
const SHARED_KEYCHAIN_WRITE_OPTIONS = {
  ...SHARED_KEYCHAIN_OPTIONS,
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
}

export const writeSharedToken = async (token: string): Promise<void> => {
  if (Platform.OS !== 'ios') return

  try {
    await SecureStore.deleteItemAsync(SHARED_TOKEN_KEY, SHARED_KEYCHAIN_OPTIONS)
    await SecureStore.setItemAsync(SHARED_TOKEN_KEY, token, SHARED_KEYCHAIN_WRITE_OPTIONS)
  } catch (error) {
    Sentry.captureException(error, { tags: { sharedToken: 'write' } })
  }
}

export const clearSharedToken = async (): Promise<void> => {
  if (Platform.OS !== 'ios') return

  try {
    await SecureStore.deleteItemAsync(SHARED_TOKEN_KEY, SHARED_KEYCHAIN_OPTIONS)
  } catch (error) {
    Sentry.captureException(error, { tags: { sharedToken: 'clear' } })
  }
}
