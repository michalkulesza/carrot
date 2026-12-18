import { useCallback, useId, useMemo, type ReactNode, type Ref } from 'react'
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetModal,
  useBottomSheetModalInternal,
  useBottomSheetTimingConfigs,
  type BottomSheetBackdropProps,
  type BottomSheetBackgroundProps,
  type BottomSheetModalProps,
  type BottomSheetProps,
} from '@gorhom/bottom-sheet'
import { Portal } from '@gorhom/portal'
import { useTranslation } from 'react-i18next'
import { Pressable, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated'
import { useReportOverlay } from '../../lib/openOverlays'
import { palette, sheetInset, sheetTiming } from '../../theme'
import { useSheetCornerRadius } from './useSheetCornerRadius'
import type { PresentableSheet } from './usePresentableSheet'

const HANDLE_WIDTH = 40
const HANDLE_HEIGHT = 5

const sheetStyles = StyleSheet.create({
  background: {
    backgroundColor: palette.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.sheetRing,
    shadowColor: palette.shadowSoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 24,
  },
  handle: { width: HANDLE_WIDTH, height: HANDLE_HEIGHT, borderRadius: HANDLE_HEIGHT / 2, backgroundColor: palette.dividerStrong },
  backdrop: { backgroundColor: palette.backdrop },
  inset: { marginHorizontal: sheetInset },
  contentClip: { flexGrow: 1, overflow: 'hidden' },
})

// Fades the shadow with the sheet's position: a closed sheet rests just below the screen edge, where a static shadow would still show.
const SheetBackground = ({ style, animatedIndex, cornerRadius }: BottomSheetBackgroundProps & { cornerRadius: number }) => {
  const shadowStyle = useAnimatedStyle(() => ({
    shadowOpacity: interpolate(animatedIndex.value, [-1, 0], [0, 1], Extrapolation.CLAMP),
  }))
  const backgroundStyle = useMemo(
    () => [style, sheetStyles.background, { borderRadius: cornerRadius }, shadowStyle],
    [style, cornerRadius, shadowStyle],
  )

  return <Animated.View pointerEvents="none" style={backgroundStyle} />
}

const renderSheetBackdrop = (props: BottomSheetBackdropProps) => (
  <BottomSheetBackdrop
    {...props}
    appearsOnIndex={0}
    disappearsOnIndex={-1}
    pressBehavior="close"
    opacity={1}
    style={[props.style, sheetStyles.backdrop]}
  />
)

const useSheetChrome = (style: BottomSheetProps['style']) => {
  const cornerRadius = useSheetCornerRadius()
  const animationConfigs = useBottomSheetTimingConfigs(sheetTiming)
  const mergedStyle = useMemo(() => [sheetStyles.inset, style], [style])
  const contentClipStyle = useMemo(
    () => [sheetStyles.contentClip, { borderBottomLeftRadius: cornerRadius, borderBottomRightRadius: cornerRadius }],
    [cornerRadius],
  )
  const renderBackground = useCallback(
    (backgroundProps: BottomSheetBackgroundProps) => <SheetBackground {...backgroundProps} cornerRadius={cornerRadius} />,
    [cornerRadius],
  )

  const chrome = {
    animationConfigs,
    detached: true,
    bottomInset: sheetInset,
    style: mergedStyle,
    enablePanDownToClose: true,
    backgroundComponent: renderBackground,
    handleIndicatorStyle: sheetStyles.handle,
  }

  return { chrome, contentClipStyle }
}

type AppSheetProps = Omit<BottomSheetModalProps, 'children'> & { children: ReactNode; ref?: Ref<BottomSheetModal> }

export const AppSheet = ({ ref, style, children, onAnimate, onDismiss, ...props }: AppSheetProps) => {
  const { chrome, contentClipStyle } = useSheetChrome(style)
  const reportOverlay = useReportOverlay()

  const handleAnimate = useCallback<NonNullable<BottomSheetModalProps['onAnimate']>>(
    (fromIndex, toIndex, fromPosition, toPosition) => {
      if (toIndex >= 0) reportOverlay(true)
      onAnimate?.(fromIndex, toIndex, fromPosition, toPosition)
    },
    [onAnimate, reportOverlay],
  )
  const handleDismiss = useCallback(() => {
    reportOverlay(false)
    onDismiss?.()
  }, [onDismiss, reportOverlay])

  return (
    <BottomSheetModal
      {...chrome}
      {...props}
      ref={ref}
      onAnimate={handleAnimate}
      onDismiss={handleDismiss}
      backdropComponent={renderSheetBackdrop}
    >
      <View style={contentClipStyle}>{children}</View>
    </BottomSheetModal>
  )
}

type PersistentSheetBackdropProps = BottomSheetBackdropProps & { targetIndex: SharedValue<number>; onPress: () => void }

// Touchable only while the sheet is meant to be open, so a tap during its slide-out reaches whatever is behind.
// pointerEvents follows targetIndex on the UI thread (no JS round trip), and a tap that still slips through after the
// target closed is ignored rather than turned into a second close.
const PersistentSheetBackdrop = ({ style, animatedIndex, targetIndex, onPress }: PersistentSheetBackdropProps) => {
  const { t } = useTranslation()
  const opacityStyle = useAnimatedStyle(() => ({
    opacity: interpolate(animatedIndex.value, [-1, 0], [0, 1], Extrapolation.CLAMP),
  }))
  const touchableProps = useAnimatedProps<ViewProps>(() => ({
    pointerEvents: targetIndex.value >= 0 ? 'auto' : 'none',
  }))
  const containerStyle = useMemo(() => [style, sheetStyles.backdrop, opacityStyle], [style, opacityStyle])
  const handlePress = useCallback(() => {
    if (targetIndex.value >= 0) onPress()
  }, [targetIndex, onPress])

  return (
    <Animated.View animatedProps={touchableProps} style={containerStyle}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
      />
    </Animated.View>
  )
}

type PersistentSheetProps = Omit<
  BottomSheetProps,
  'ref' | 'index' | 'animatedIndex' | 'animateOnMount' | 'onAnimate' | 'backdropComponent' | 'children' | 'style'
> & { sheet: PresentableSheet; children: ReactNode; style?: StyleProp<ViewStyle> }

// A plain BottomSheet teleported into the modal provider's host, so it looks like an AppSheet but isn't in gorhom's
// modal queue (see usePresentableSheet).
export const PersistentSheet = ({ sheet, style, children, ...props }: PersistentSheetProps) => {
  const { hostName, containerLayoutState } = useBottomSheetModalInternal()
  const portalName = useId()
  const { chrome, contentClipStyle } = useSheetChrome(style)
  const { targetIndex, close } = sheet
  const renderBackdrop = useCallback(
    (backdropProps: BottomSheetBackdropProps) => (
      <PersistentSheetBackdrop {...backdropProps} targetIndex={targetIndex} onPress={close} />
    ),
    [targetIndex, close],
  )

  if (!sheet.mounted) return null

  return (
    <Portal name={portalName} hostName={hostName}>
      <BottomSheet
        ref={sheet.ref}
        {...chrome}
        {...props}
        {...sheet.sheetProps}
        containerLayoutState={containerLayoutState}
        $modal
        backdropComponent={renderBackdrop}
      >
        <View style={contentClipStyle}>{children}</View>
      </BottomSheet>
    </Portal>
  )
}
