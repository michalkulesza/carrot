import { withNavigationNonce } from '../src/context/TimerContext/helpers'

export const redirectSystemPath = ({ path }: { path: string }) => {
  try {
    return withNavigationNonce(path)
  } catch {
    return '/'
  }
}
