import * as SecureStore from 'expo-secure-store'
import { createSessionRenewer } from '@carrot/shared/utils/sessionRenewer'
import { createSessionTokenStore } from '@carrot/shared/utils/sessionTokenStore'
import { getToken, mobileClient, setToken } from '../api/client'
import { clearSharedToken, writeSharedToken } from './sharedAuthToken'

export const TOKEN_KEY = 'pk_auth_token'

// The main key is only ever overwritten (never deleted first), so a failed write keeps the old session.
export const sessionTokenStore = createSessionTokenStore({
  persist: async (token) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token)
    await writeSharedToken(token)
  },
  erase: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    await clearSharedToken()
  },
  getToken,
  setToken,
})

export const sessionRenewer = createSessionRenewer({
  getToken,
  renewSession: () => mobileClient.renewSession(),
  replaceToken: sessionTokenStore.replace,
})
