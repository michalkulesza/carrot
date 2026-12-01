import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { paletteTones, palette, photoTextShadow, radius, screenGutter, space, typography } from '../../theme'

const TILE_SIZE = 40
const GLYPH_SIZE = 24
const GLYPH_STROKE_WIDTH = 2.4
const TOP_OFFSET = 22
const GLYPH_PATH = 'M7 3.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V4.5a1 1 0 0 1 1-1z'
const GLYPH_STROKE = paletteTones.action[0]

const BrandMark = () => {
  const insets = useSafeAreaInsets()
  const top = insets.top + TOP_OFFSET

  return (
    <View pointerEvents="none" style={[styles.row, { top }]} accessible accessibilityRole="header" accessibilityLabel="carrot">
      <View style={styles.tile}>
        <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
          <Path
            d={GLYPH_PATH}
            stroke={GLYPH_STROKE}
            strokeWidth={GLYPH_STROKE_WIDTH}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      </View>
      <Text style={[typography.wordmark, photoTextShadow, styles.wordmark]}>carrot</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: screenGutter, flexDirection: 'row', alignItems: 'center', gap: space.md },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: radius.thumb,
    backgroundColor: palette.onImage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: { color: palette.onImage },
})

export default memo(BrandMark)
