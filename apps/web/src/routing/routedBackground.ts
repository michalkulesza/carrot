import { createUuid } from '@carrot/shared/utils/randomId'
import type { Location } from 'react-router-dom'

export type RouteState = {
  background?: Location
  marker?: string
  recipeMode?: 'editing'
}

export const documentMarker = createUuid()

export const currentBackground = (location: Location): Location | undefined => {
  const state = location.state as RouteState | null

  return state?.marker === documentMarker ? state.background : undefined
}

export const getRoutedBackground = (location: Location): Location | undefined =>
  currentBackground(location)
