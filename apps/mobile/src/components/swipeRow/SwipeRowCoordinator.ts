import { createContext, useContext } from 'react'

export interface SwipeRowMethods {
  close: () => void
}

export interface SwipeRowCoordinator {
  register: (id: string, methods: SwipeRowMethods) => () => void
  notifyOpening: (id: string) => void
  closeAll: () => void
}

const NOOP_COORDINATOR: SwipeRowCoordinator = {
  register: () => () => {},
  notifyOpening: () => {},
  closeAll: () => {},
}

export const SwipeRowCoordinatorContext = createContext<SwipeRowCoordinator>(NOOP_COORDINATOR)

export const useSwipeRowCoordinator = () => useContext(SwipeRowCoordinatorContext)
