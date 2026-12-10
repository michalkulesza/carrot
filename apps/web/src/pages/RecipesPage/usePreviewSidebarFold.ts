import { useEffect, useRef } from 'react'
import { useSidebarFold } from '../../context/SidebarFoldContext'

/** Folds the sidebar to its icon rail while a preview is open and restores the previous state after. */
export const usePreviewSidebarFold = (open: boolean) => {
  const { folded, setFolded } = useSidebarFold()
  const foldedRef = useRef(folded)
  useEffect(() => {
    foldedRef.current = folded
  }, [folded])

  useEffect(() => {
    if (!open) return
    const previous = foldedRef.current
    setFolded(true)

    return () => setFolded(previous)
  }, [open, setFolded])
}
