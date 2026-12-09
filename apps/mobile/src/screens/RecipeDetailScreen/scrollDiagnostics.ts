// Dev-only bookkeeping that lets a device log tell a user-driven scroll from an unexplained offset jump.

export const SCROLL_JUMP_THRESHOLD_PX = 150
const PROGRAMMATIC_SCROLL_WINDOW_MS = 700

export const headerDiagnostics = { lastLabel: 'none', lastAt: 0 }

export const logHeaderSetOptions = (label: string) => {
  if (!__DEV__) return
  headerDiagnostics.lastLabel = label
  headerDiagnostics.lastAt = Date.now()
  console.log(`[header] setOptions ${label}`)
}

export const createScrollJumpMonitor = () => {
  let lastOffset = 0
  let dragging = false
  let momentum = false
  let programmaticUntil = 0

  return {
    markProgrammaticScroll: () => {
      programmaticUntil = Date.now() + PROGRAMMATIC_SCROLL_WINDOW_MS
    },
    onBeginDrag: () => {
      dragging = true
    },
    onEndDrag: () => {
      dragging = false
    },
    onMomentumBegin: () => {
      momentum = true
    },
    onMomentumEnd: () => {
      momentum = false
    },
    onScroll: (offset: number) => {
      const delta = offset - lastOffset
      const previous = lastOffset
      lastOffset = offset
      if (Math.abs(delta) <= SCROLL_JUMP_THRESHOLD_PX) return
      if (dragging || momentum || Date.now() < programmaticUntil) return

      const now = Date.now()
      console.log('[scroll-jump]', {
        from: Math.round(previous),
        to: Math.round(offset),
        lastHeaderSetOptions: headerDiagnostics.lastLabel,
        msSinceHeaderSetOptions: headerDiagnostics.lastAt ? now - headerDiagnostics.lastAt : null,
      })
    },
  }
}
