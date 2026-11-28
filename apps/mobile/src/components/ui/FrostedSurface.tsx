import { memo, useMemo } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { BlurView } from 'expo-blur'
import { useResolvedColorScheme } from '../../context/ColorSchemeContext'
import { palette, radius, type RadiusKey } from '../../theme'

export type FrostedSurfaceTone = 'neutral' | 'action'

interface FrostedSurfaceProps {
  tone?: FrostedSurfaceTone
  radiusKey?: RadiusKey
  style?: StyleProp<ViewStyle>
}

export const FROST_BLUR_INTENSITY = 45

const FrostedSurface = ({ tone = 'neutral', radiusKey = 'round', style }: FrostedSurfaceProps) => {
  const colorScheme = useResolvedColorScheme()
  const isAction = tone === 'action'
  const borderRadius = radius[radiusKey]

  const outerStyle = useMemo(
    () => [
      StyleSheet.absoluteFill,
      styles.shadow,
      { borderRadius, backgroundColor: isAction ? palette.action : palette.frostFill },
      style,
    ],
    [borderRadius, isAction, style],
  )
  const clipStyle = useMemo(() => [StyleSheet.absoluteFill, styles.clip, { borderRadius }], [borderRadius])

  return (
    <View pointerEvents="none" style={outerStyle}>
      {isAction ? null : (
        <View style={clipStyle}>
          <BlurView
            style={StyleSheet.absoluteFill}
            intensity={FROST_BLUR_INTENSITY}
            tint={colorScheme === 'dark' ? 'dark' : 'light'}
            blurMethod="dimezisBlurViewSdk31Plus"
          />
          <View style={[StyleSheet.absoluteFill, styles.ring, { borderRadius }]} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: palette.shadowSoft,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  clip: { overflow: 'hidden' },
  ring: { borderWidth: StyleSheet.hairlineWidth, borderColor: palette.frostRing },
})

export default memo(FrostedSurface)
