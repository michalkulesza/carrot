import { useCallback } from 'react'
import { useCookingMode } from '../../context/CookingModeContext'
import { useWakeLock } from '../../hooks/useWakeLock'

export const useScreenWakeLock = (recipeIsOpen: boolean) => {
  const { enabled: active, setEnabled } = useCookingMode()
  useWakeLock(active && recipeIsOpen)

  const toggle = useCallback(() => {
    setEnabled(!active)
  }, [active, setEnabled])

  return {
    active,
    toggle,
  }
}
