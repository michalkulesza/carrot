import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { createSessionRestorer } from '@carrot/shared/utils/sessionRestorer'
import type { AuthUser } from '@carrot/shared/types'
import { getToken, mobileClient, setToken } from '../api/client'
import { readLastUser } from '../storage/lastUser'
import { TOKEN_KEY } from '../utils/sessionToken'
import { writeSharedToken } from '../utils/sharedAuthToken'

interface SessionRestoreHandlers {
  onUser: (user: AuthUser, fromCache: boolean) => void
  onSignedOut: () => void
  onNoToken: () => Promise<void>
}

// Restores the stored session at launch. Only a real 401 signs out; a locked keychain, network errors and 5xx
// keep the token and are retried with backoff and on every foreground.
export const useSessionRestore = (handlers: SessionRestoreHandlers): { loading: boolean } => {
  const [loading, setLoading] = useState(true)
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  useEffect(() => {
    const restorer = createSessionRestorer<AuthUser>({
      readToken: async () => {
        const stored = await SecureStore.getItemAsync(TOKEN_KEY)
        if (stored) void writeSharedToken(stored)

        return stored
      },
      getToken,
      setToken,
      loadUser: () => mobileClient.getMe(),
      readCachedUser: readLastUser,
      onUser: (user, fromCache) => handlersRef.current.onUser(user, fromCache),
      onSignedOut: () => handlersRef.current.onSignedOut(),
      onNoToken: () => handlersRef.current.onNoToken(),
      onSettled: (outcome) => {
        // A background-started app can't read the keychain yet; wait for the foreground retry instead of
        // flashing the sign-in screen.
        if (outcome === 'keychain_unavailable' && AppState.currentState !== 'active') return

        setLoading(false)
      },
    })

    void restorer.start()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void restorer.retryNow()
    })

    return () => {
      restorer.stop()
      subscription.remove()
    }
  }, [])

  return { loading }
}
