import { useCallback, useEffect, useState } from 'react'
import type { ContextMenuRequest, ContextMenuSubmenu } from './types'

type Nav = 'push' | 'pop' | null

interface PagesState {
  trail: ContextMenuSubmenu[]
  nav: Nav
}

const INITIAL: PagesState = { trail: [], nav: null }

/** Push-submenu stack for one opening: the root page plus any submenus entered. */
export const useMenuPages = (request: ContextMenuRequest | null) => {
  const [state, setState] = useState<PagesState>(INITIAL)

  useEffect(() => setState(INITIAL), [request])

  const push = useCallback(
    (submenu: ContextMenuSubmenu) => setState((prev) => ({ trail: [...prev.trail, submenu], nav: 'push' })),
    [],
  )
  const back = useCallback(
    () => setState((prev) => (prev.trail.length ? { trail: prev.trail.slice(0, -1), nav: 'pop' } : prev)),
    [],
  )

  const current = state.trail[state.trail.length - 1]

  return { current, depth: state.trail.length, nav: state.nav, push, back }
}
