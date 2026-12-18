import { useEffect } from 'react'
import { AppState } from 'react-native'
import { sessionRenewer } from '../utils/sessionToken'

// Pass only a user the server has confirmed: renewing swaps the token a launch retry may still be using.
export const useSessionRenewal = (userId: string | undefined) => {
  useEffect(() => {
    if (!userId) return

    void sessionRenewer.renew()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sessionRenewer.renew()
    })

    return () => subscription.remove()
  }, [userId])
}
