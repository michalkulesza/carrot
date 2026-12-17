import { useCallback, useMemo, useState } from 'react'
import { CookingModeContext } from './useCookingMode'
import { safeGet, safeSet } from '../utils/safeStorage'

type CookingModeProviderProps = {
  children: React.ReactNode
}

const STORAGE_KEY = 'wakelock-default'

export const CookingModeProvider = ({ children }: CookingModeProviderProps) => {
  const [enabled, setEnabledState] = useState(
    () => safeGet(STORAGE_KEY) === '1'
  )

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next)
    safeSet(STORAGE_KEY, next ? '1' : '0')
  }, [])

  const value = useMemo(() => ({ enabled, setEnabled }), [enabled, setEnabled])

  return (
    <CookingModeContext.Provider value={value}>
      {children}
    </CookingModeContext.Provider>
  )
}
