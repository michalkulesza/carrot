/** One open overlay in the focus-layer stack (dialog, sheet, popover, menu). */
export interface FocusLayer {
  readonly id: number
  /** Modal layers trap Tab and make the page behind them inert. */
  readonly modal: boolean
}

export interface FocusLayerStack {
  push: (modal: boolean) => FocusLayer
  /** Safe to call twice or for a layer that was never pushed. */
  remove: (layer: FocusLayer) => void
  /** The most recently opened layer still open: the only one that may react to Escape or Tab. */
  isTop: (layer: FocusLayer) => boolean
  top: () => FocusLayer | undefined
  size: () => number
}

/** Pure bookkeeping for nested overlays; the DOM work lives in `useDialogFocus`. */
export const createFocusLayerStack = (): FocusLayerStack => {
  let nextId = 1
  let layers: FocusLayer[] = []

  return {
    push: (modal) => {
      const layer = { id: nextId++, modal }
      layers = [...layers, layer]

      return layer
    },
    remove: (layer) => {
      layers = layers.filter((entry) => entry.id !== layer.id)
    },
    isTop: (layer) => layers[layers.length - 1]?.id === layer.id,
    top: () => layers[layers.length - 1],
    size: () => layers.length,
  }
}

/** The app-wide stack shared by every `useDialogFocus` caller. */
export const focusLayers = createFocusLayerStack()

/**
 * Where Tab should wrap to inside a trapped layer, or null to let the browser move focus.
 * `index` is the focused element's position among the layer's tabbable elements, or -1 when
 * focus is on the container itself (or an element that is not tabbable).
 */
export const tabWrapTarget = (
  index: number,
  count: number,
  backwards: boolean
): number | null => {
  if (count === 0) return null
  if (index === -1) return backwards ? count - 1 : 0
  if (!backwards && index === count - 1) return 0
  if (backwards && index === 0) return count - 1

  return null
}
