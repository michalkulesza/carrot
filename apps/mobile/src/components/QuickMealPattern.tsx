import { memo, useMemo } from 'react'
import Svg, { Defs, G, Rect, Text, TSpan, Use } from 'react-native-svg'
import { useResolvedColorScheme } from '../context/ColorSchemeContext'
import { paletteTones } from '../theme'

const ROTATION = -14
const ROTATION_RADIANS = (Math.abs(ROTATION) * Math.PI) / 180
const LINE_HEIGHT_RATIO = 1.15
const ROW_SHIFT_STEP = 37
const ROW_SHIFT_CYCLE = 120
// Bold letters are guessed at 0.55em each; the margin covers names made of narrow letters.
const LETTER_WIDTH_RATIO = 0.55
const WIDTH_MARGIN = 1.6

const FILLED_FIRST = 'filledFirst'
const OUTLINED_FIRST = 'outlinedFirst'

const getFontSize = (shortSide: number) => {
  if (shortSide < 60) return 9
  if (shortSide < 200) return 20

  return 24
}

interface PatternRow {
  key: number
  x: number
  y: number
  href: string
}

interface PatternLayout {
  rows: PatternRow[]
  repeatIndexes: number[]
}

const buildLayout = (name: string, width: number, height: number, fontSize: number): PatternLayout => {
  const lineHeight = fontSize * LINE_HEIGHT_RATIO
  const start = -(Math.ceil(Math.hypot(width, height)) + 40) / 2
  // Half the size of the card as seen from the tilted rows: anything outside it is never visible.
  const halfWidth = (width * Math.cos(ROTATION_RADIANS) + height * Math.sin(ROTATION_RADIANS)) / 2
  const halfHeight = (width * Math.sin(ROTATION_RADIANS) + height * Math.cos(ROTATION_RADIANS)) / 2

  const rows: PatternRow[] = []
  for (let i = 0; start + i * lineHeight < halfHeight + lineHeight; i++) {
    const y = start + i * lineHeight
    if (y < -halfHeight - lineHeight) continue

    const x = start - ((i * ROW_SHIFT_STEP) % ROW_SHIFT_CYCLE)
    rows.push({ key: i, x, y, href: `#${i % 2 === 1 ? OUTLINED_FIRST : FILLED_FIRST}` })
  }

  const rowLength = halfWidth - start + ROW_SHIFT_CYCLE
  const repeatWidth = name.length * fontSize * LETTER_WIDTH_RATIO + fontSize
  const repeats = Math.ceil((rowLength * WIDTH_MARGIN) / repeatWidth)

  return { rows, repeatIndexes: Array.from({ length: repeats }, (_, index) => index) }
}

interface RowTemplateProps {
  id: string
  name: string
  repeatIndexes: number[]
  fontSize: number
  ink: string
}

const RowTemplate = ({ id, name, repeatIndexes, fontSize, ink }: RowTemplateProps) => {
  const strokeWidth = fontSize < 12 ? 1 : 1.2
  const outlinedRemainder = id === OUTLINED_FIRST ? 0 : 1

  return (
    <G id={id}>
      <Text fontSize={fontSize} fontWeight="800" letterSpacing={fontSize * -0.01}>
        {repeatIndexes.map((index) => [
          index % 2 === outlinedRemainder ? (
            <TSpan key={`n${index}`} fill="none" stroke={ink} strokeWidth={strokeWidth}>
              {name}
            </TSpan>
          ) : (
            <TSpan key={`n${index}`} fill={ink}>
              {name}
            </TSpan>
          ),
          <TSpan key={`s${index}`} fill={ink} fontWeight="400" fillOpacity={0.6}>
            {' · '}
          </TSpan>,
        ])}
      </Text>
    </G>
  )
}

interface QuickMealPatternProps {
  name: string
  width: number
  height: number
}

// Only two rows of text exist; every visible row is a <Use> of one of them. An SVG <Pattern> can't do this: on iOS
// react-native-svg ignores patternTransform and draws emoji outside the tile.
const QuickMealPattern = ({ name, width, height }: QuickMealPatternProps) => {
  const isDark = useResolvedColorScheme() === 'dark'
  const toneIndex = isDark ? 1 : 0
  const background = paletteTones.quickMealBackground[toneIndex]
  const ink = paletteTones.quickMealInk[toneIndex]
  const opacity = isDark ? 0.13 : 0.14

  const fontSize = getFontSize(Math.min(width, height))
  const groupTransform = `translate(${width / 2} ${height / 2}) rotate(${ROTATION})`
  const { rows, repeatIndexes } = useMemo(
    () => buildLayout(name, width, height, fontSize),
    [name, width, height, fontSize],
  )
  const template = { name, repeatIndexes, fontSize, ink }

  return (
    <Svg width={width} height={height} accessible={false} pointerEvents="none">
      <Defs>
        <RowTemplate id={FILLED_FIRST} {...template} />
        <RowTemplate id={OUTLINED_FIRST} {...template} />
      </Defs>
      <Rect width={width} height={height} fill={background} />
      <G transform={groupTransform} opacity={opacity}>
        {rows.map((row) => (
          <Use key={row.key} href={row.href} x={row.x} y={row.y} />
        ))}
      </G>
    </Svg>
  )
}

export default memo(QuickMealPattern)
