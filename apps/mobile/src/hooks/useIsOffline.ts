import { useEffect, useState } from 'react'
import { useNetworkState } from 'expo-network'

const OFFLINE_DELAY_MS = 1000

// Offline only when the OS says so explicitly; unknown (undefined) values count as online.
// Going offline is debounced so brief drops don't flicker; coming back online is immediate.
export const useIsOffline = () => {
  const { isConnected, isInternetReachable } = useNetworkState()
  const offline = isConnected === false || isInternetReachable === false
  const [debouncedOffline, setDebouncedOffline] = useState(false)

  useEffect(() => {
    if (!offline) {
      setDebouncedOffline(false)
      return
    }
    const timer = setTimeout(() => setDebouncedOffline(true), OFFLINE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [offline])

  return debouncedOffline
}
