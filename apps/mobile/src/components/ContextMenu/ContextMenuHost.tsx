import { memo, useCallback, useEffect } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  Keyframe,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { palette } from '../../theme'
import { lightHaptic } from '../ui/haptics'
import { MENU_ENTER_MS, MENU_ENTER_SCALE, MENU_EXIT_MS, MENU_PAGE_MS, MENU_PAGE_SHIFT, MENU_WIDTH, MENU_WIDTH_WIDE } from './constants'
import MenuPage from './MenuPage'
import type { ContextMenuItem, ContextMenuRequest } from './types'
import { useMenuPages } from './useMenuPages'
import { useMenuPlacement } from './useMenuPlacement'

const pushEntering = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: MENU_PAGE_SHIFT }] },
  100: { opacity: 1, transform: [{ translateX: 0 }] },
}).duration(MENU_PAGE_MS)

const popEntering = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: -MENU_PAGE_SHIFT }] },
  100: { opacity: 1, transform: [{ translateX: 0 }] },
}).duration(MENU_PAGE_MS)

interface ContextMenuHostProps {
  request: ContextMenuRequest | null
  open: boolean
  visible: boolean
  onSelect: (action?: () => void) => void
  onRequestClose: () => void
  onExited: () => void
  onDismiss: () => void
}

const ContextMenuHost = ({ request, open, visible, onSelect, onRequestClose, onExited, onDismiss }: ContextMenuHostProps) => {
  const reduceMotion = useReducedMotion()
  const progress = useSharedValue(0)
  const { current, depth, nav, push, back } = useMenuPages(request)
  const { overlayRef, handleOverlayLayout, handleContentLayout, placement, contentHeight } = useMenuPlacement(
    request?.anchor,
    !!request?.wide,
    !!request?.cornerAnchored,
    request?.anchorGap,
    request?.align,
    request,
  )
  const placed = placement !== null

  useEffect(() => {
    if (!request) return

    if (open) {
      if (placed) progress.value = withTiming(1, { duration: reduceMotion ? 0 : MENU_ENTER_MS, easing: Easing.out(Easing.cubic) })

      return
    }

    progress.value = withTiming(
      0,
      { duration: reduceMotion ? 0 : MENU_EXIT_MS, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) runOnJS(onExited)()
      },
    )
  }, [request, open, placed, reduceMotion, progress, onExited])

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }))
  const menuStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: MENU_ENTER_SCALE + (1 - MENU_ENTER_SCALE) * progress.value }],
  }))

  const handleItemPress = useCallback(
    (item: ContextMenuItem) => {
      if (item.submenu) {
        lightHaptic()
        push(item.submenu)

        return
      }

      onSelect(item.onPress)
    },
    [onSelect, push],
  )

  const isChild = depth > 0
  const items = current?.items ?? request?.items ?? []
  const overflowing = placement ? contentHeight > placement.style.maxHeight : false
  const entering = nav === 'push' ? pushEntering : nav === 'pop' ? popEntering : undefined

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onRequestClose}
      onDismiss={onDismiss}
    >
      {request ? (
        <View
          ref={overlayRef}
          style={StyleSheet.absoluteFill}
          onLayout={handleOverlayLayout}
          accessibilityViewIsModal
          onAccessibilityEscape={onRequestClose}
        >
          <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]} pointerEvents="none" />
          <Pressable style={StyleSheet.absoluteFill} onPress={onRequestClose} accessible={false} />
          <Animated.View
            style={[styles.menu, placement?.style, !placement && { width: request.wide ? MENU_WIDTH_WIDE : MENU_WIDTH }, placement && { transformOrigin: placement.origin }, menuStyle]}
            pointerEvents={placed ? 'auto' : 'none'}
            accessibilityLabel={request.accessibilityLabel}
          >
            <ScrollView
              scrollEnabled={overflowing}
              showsVerticalScrollIndicator={false}
              style={overflowing ? undefined : styles.visible}
              bounces={false}
            >
              <View onLayout={handleContentLayout}>
                <Animated.View key={depth} entering={entering}>
                  <MenuPage
                    items={items}
                    onItemPress={handleItemPress}
                    onBannerPress={onSelect}
                    title={isChild ? undefined : request.title}
                    message={isChild ? undefined : request.message}
                    tip={isChild ? undefined : request.tip}
                    banner={isChild ? undefined : request.banner}
                    backTitle={current?.title}
                    onBack={back}
                  />
                </Animated.View>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      ) : null}
    </Modal>
  )
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: palette.menuScrim },
  menu: { position: 'absolute', left: 0 },
  visible: { overflow: 'visible' },
})

export default memo(ContextMenuHost)
