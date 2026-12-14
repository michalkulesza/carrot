import { StyleSheet } from 'react-native'
import { radius } from '../../theme'
import { useResolvedTone } from '../../hooks/useResolvedTone'

export const DRAG_LIFT_SCALE = 1.03

const LIFT_SHADOW_OFFSET_Y = 8
const LIFT_SHADOW_RADIUS = 16

// Shared "lifted card" look for Drax hover previews: scale (via `hoverDraggingStyle`), hairline ring and the menu's dark shadow.
export const dragLiftStyles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: LIFT_SHADOW_OFFSET_Y },
    shadowOpacity: 1,
    shadowRadius: LIFT_SHADOW_RADIUS,
  },
})

export const DRAG_LIFT_HOVER_STYLE = { transform: [{ scale: DRAG_LIFT_SCALE }] }

// The hover mounts outside the list's view tree, so colours are resolved to the app scheme instead of left as dynamic system colours.
export const useDragLiftColors = () => ({
  borderColor: useResolvedTone('outlineSubtle'),
  backgroundColor: useResolvedTone('card'),
  shadowColor: useResolvedTone('menuShadow'),
})
