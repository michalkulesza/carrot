import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { palette, radius, space, typography } from '../../theme'

const TILE_SIZE = 52
const GLYPH_SIZE = 28
const GLYPH_STROKE_WIDTH = 2.4
const GLYPH_PATH = 'M7 3.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V4.5a1 1 0 0 1 1-1z'

const BrandMark = () => (
  <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="carrot">
    <View style={styles.tile}>
      <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
        <Path
          d={GLYPH_PATH}
          stroke={palette.onImage}
          strokeWidth={GLYPH_STROKE_WIDTH}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </Svg>
    </View>
    <Text style={[typography.wordmark, styles.wordmark]}>carrot</Text>
  </View>
)

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.md },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: radius.tile,
    backgroundColor: palette.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: { color: palette.ink },
})

export default memo(BrandMark)
