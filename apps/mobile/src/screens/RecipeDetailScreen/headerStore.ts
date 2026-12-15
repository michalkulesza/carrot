import { useSyncExternalStore } from 'react'
import type { HouseholdOut } from '@carrot/shared/types'

// Dynamic header state lives here instead of in `setOptions` payloads: rebuilding header options rebuilds the native
// navigation items, which on iOS can reset the page ScrollView's offset. Options are set once per mode; the header
// item components subscribe to this store and re-render themselves.

export interface HeaderState {
  editPending: boolean
  transitioning: boolean
  editDirty: boolean
  saveDisabled: boolean
  households: HouseholdOut[]
  recipeHouseholdIds: string[]
  unitSetting: string
  showOriginalUnits: boolean
}

export interface HeaderHandlers {
  onEdit: () => void
  onCancel: () => void
  onSave: () => void
  onOpenMealPlanSheet: () => void
  onPressRecipeAction: (event: { nativeEvent: { event: string } }) => void
  onSharePublicly: () => void
}

const noop = () => {}

export const createHeaderStore = () => {
  let state: HeaderState = {
    editPending: false,
    transitioning: false,
    editDirty: false,
    saveDisabled: true,
    households: [],
    recipeHouseholdIds: [],
    unitSetting: 'original',
    showOriginalUnits: false,
  }
  const listeners = new Set<() => void>()
  // Always called through this object (never captured), so the latest screen callbacks are used.
  const handlers: HeaderHandlers = {
    onEdit: noop,
    onCancel: noop,
    onSave: noop,
    onOpenMealPlanSheet: noop,
    onPressRecipeAction: noop,
    onSharePublicly: noop,
  }

  const set = (patch: Partial<HeaderState>) => {
    const keys = Object.keys(patch) as (keyof HeaderState)[]
    if (keys.every((key) => Object.is(state[key], patch[key]))) return

    state = { ...state, ...patch }
    listeners.forEach((listener) => listener())
  }

  return {
    handlers,
    set,
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export type HeaderStore = ReturnType<typeof createHeaderStore>

export const useHeaderState = (store: HeaderStore): HeaderState =>
  useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
