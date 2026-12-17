import { useCallback, useRef, useState } from 'react'
import { pointAnchor, toAnchor } from '../ContextMenu/helpers'
import type { ContextMenuAnchor } from '../ContextMenu/types'

interface OpenRowMenu {
  anchor: ContextMenuAnchor
  /** New for every open so a re-open (e.g. right-click again) remounts the menu. */
  key: number
}

/** Open state for a row's menu, opened from the ··· button (toggle) or by right-click at the cursor. */
export const useRowMenu = () => {
  const [menu, setMenu] = useState<OpenRowMenu | null>(null)
  const nextKey = useRef(0)

  const toggleFromButton = useCallback((e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation()
    const anchor = toAnchor(e.currentTarget.getBoundingClientRect())
    const key = ++nextKey.current
    setMenu((current) => (current ? null : { anchor, key }))
  }, [])

  const openAtCursor = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const anchor = pointAnchor(e.clientX, e.clientY)
    setMenu({ anchor, key: ++nextKey.current })
  }, [])

  /** Opens the menu at a viewport point (touch long-press). */
  const openAtPoint = useCallback((x: number, y: number) => {
    setMenu({ anchor: pointAnchor(x, y), key: ++nextKey.current })
  }, [])

  const close = useCallback(() => setMenu(null), [])

  return { menu, toggleFromButton, openAtCursor, openAtPoint, close }
}
