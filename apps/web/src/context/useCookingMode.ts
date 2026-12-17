import { createContext, useContext } from 'react'

type CookingModeContextValue = {
  enabled: boolean
  setEnabled: (enabled: boolean) => void
}

export const CookingModeContext = createContext<CookingModeContextValue>({
  enabled: false,
  setEnabled: () => {},
})

export const useCookingMode = () => useContext(CookingModeContext)
