import { useEffect } from 'react'
import { shouldClosePreviewOnEscape } from './helpers'

/** Closes on Escape (before the bulk bar's handler sees it) unless something opened from the panel (modal, menu) is already handling it. */
export const usePreviewEscape = (onClose: () => void, blocked: boolean) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!shouldClosePreviewOnEscape(event, document, blocked)) return
      // Mark handled so a multi-select bar listening afterwards leaves the selection for the next Escape.
      event.preventDefault()
      onClose()
    }
    // Capture phase: runs before the bubbling listeners, so order is menu/modal > preview > selection.
    window.addEventListener('keydown', handleKeyDown, true)

    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [blocked, onClose])
}
