import type { Location } from 'react-router-dom'
import { getRoutedBackground } from './RouteNavigationContext'
import { RECIPES_PATH } from './routeState'

/**
 * The page the user is on once overlays are ignored: an overlay route (`/recipe/:id`, `/r/:token`)
 * keeps its background page, and a bare recipe URL sits on top of the recipes page.
 */
export const getContentLocation = (location: Location): Location =>
  getRoutedBackground(location) ??
  (location.pathname.startsWith('/recipe/')
    ? {
        ...location,
        pathname: RECIPES_PATH,
        search: '',
        hash: '',
        state: null,
      }
    : location)
