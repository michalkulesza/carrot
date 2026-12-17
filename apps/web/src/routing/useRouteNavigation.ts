import { createContext, useContext } from 'react'
import type { Location } from 'react-router-dom'
import type { AddRecipeFocus, ImportMode, StepLocation } from './routeState'

export type RouteNavigation = {
  openRecipe: (
    id: string,
    options?: {
      editing?: boolean
      step?: StepLocation
      cook?: boolean
      background?: Location
    }
  ) => void
  openRelatedRecipe: (id: string) => void
  openAddRecipe: (
    mode?: ImportMode,
    options?: { focus?: AddRecipeFocus }
  ) => void
  openCookMode: () => void
  closeCookMode: () => void
  closeOverlay: (replace?: boolean) => void
}

export const RouteNavigationContext = createContext<RouteNavigation | null>(
  null
)

export const useRouteNavigation = () => {
  const context = useContext(RouteNavigationContext)
  if (!context)
    throw new Error(
      'useRouteNavigation must be used within RouteNavigationProvider'
    )

  return context
}
