import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeOut, Keyframe } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { selectionHaptic } from '../ui/haptics'
import { MENU_BLOCK_GAP, MENU_ENTER_MS, MENU_ENTER_SCALE, MENU_EXIT_MS, MENU_WIDTH } from './constants'
import MenuBlock from './MenuBlock'
import { estimateMenuHeight, placeMenu } from './positioning'
import type { ContextMenuAnchor, ContextMenuItem } from './types'

const entering = new Keyframe({
  0: { opacity: 0, transform: [{ scale: MENU_ENTER_SCALE }] },
  100: { opacity: 1, transform: [{ scale: 1 }] },
}).duration(MENU_ENTER_MS)

const exiting = FadeOut.duration(MENU_EXIT_MS)

interface ContextMenuProps {
  anchor: ContextMenuAnchor | null
  items: ContextMenuItem[]
  onClose: () => void
  accessibilityLabel?: string
  insetTop?: number
  insetBottom?: number
}

interface OverlayLayout {
  x: number
  y: number
  width: number
  height: number
}

const ContextMenu = ({ anchor, items, onClose, accessibilityLabel, insetTop, insetBottom }: ContextMenuProps) => {
  const safeInsets = useSafeAreaInsets()
  const overlayRef = useRef<View>(null)
  const handledRef = useRef(false)
  const [layout, setLayout] = useState<OverlayLayout | null>(null)

  useEffect(() => {
    handledRef.current = false
    if (!anchor) setLayout(null)
  }, [anchor])

  const measureOverlay = useCallback(() => {
    overlayRef.current?.measureInWindow((x, y, width, height) => setLayout({ x, y, width, height }))
  }, [])

  const blocks = useMemo(
    () => [items.filter((item) => !item.destructive), items.filter((item) => item.destructive)].filter((b) => b.length),
    [items],
  )

  const handleSelect = useCallback(
    (item: ContextMenuItem) => {
      if (handledRef.current) return

      handledRef.current = true
      selectionHaptic()
      onClose()
      item.onPress()
    },
    [onClose],
  )

  const menuStyle = useMemo(() => {
    if (!anchor || !layout) return null

    const placement = placeMenu({
      anchor: { ...anchor, x: anchor.x - layout.x, y: anchor.y - layout.y },
      menuHeight: estimateMenuHeight(items.length, blocks.length),
      viewport: layout,
      insetTop: insetTop ?? safeInsets.top,
      insetBottom: insetBottom ?? safeInsets.bottom,
    })

    return [styles.menu, placement]
  }, [anchor, layout, items.length, blocks.length, insetTop, insetBottom, safeInsets.top, safeInsets.bottom])

  if (!anchor) return null

  return (
    <Animated.View
      ref={overlayRef}
      style={StyleSheet.absoluteFill}
      exiting={exiting}
      onLayout={measureOverlay}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      {menuStyle ? (
        <Animated.View style={menuStyle} entering={entering} accessibilityLabel={accessibilityLabel}>
          {blocks.map((block) => (
            <MenuBlock key={block[0].key} items={block} onSelect={handleSelect} />
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  menu: { position: 'absolute', width: MENU_WIDTH, gap: MENU_BLOCK_GAP },
})

export default memo(ContextMenu)
