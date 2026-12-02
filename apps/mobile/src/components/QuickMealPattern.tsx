import { memo, useMemo } from 'react'
import Svg, { G, Rect, Text, TSpan } from 'react-native-svg'
import { useResolvedColorScheme } from '../context/ColorSchemeContext'
import { paletteTones } from '../theme'

const ROTATION = -14
const LINE_HEIGHT_RATIO = 1.15
const ROW_SHIFT_STEP = 37
const ROW_SHIFT_CYCLE = 120

const getFontSize = (shortSide: number) => {
  if (shortSide < 60) return 9
  if (shortSide < 200) return 20

  return 24
}

interface PatternRow {
  key: number
  x: number
  y: number
  outlinedFirst: boolean
}

const buildRows = (diagonal: number, lineHeight: number): PatternRow[] => {
  const rows: PatternRow[] = []

  for (let i = 0; i * lineHeight < diagonal + lineHeight * 2; i++) {
    rows.push({
      key: i,
      x: -diagonal / 2 - ((i * ROW_SHIFT_STEP) % ROW_SHIFT_CYCLE),
      y: -diagonal / 2 + i * lineHeight,
      outlinedFirst: i % 2 === 1,
    })
  }

  return rows
}

interface QuickMealPatternProps {
  name: string
  width: number
  height: number
}

const QuickMealPattern = ({ name, width, height }: QuickMealPatternProps) => {
  const isDark = useResolvedColorScheme() === 'dark'
  const toneIndex = isDark ? 1 : 0
  const background = paletteTones.quickMealBackground[toneIndex]
  const ink = paletteTones.quickMealInk[toneIndex]
  const opacity = isDark ? 0.13 : 0.14

  const fontSize = getFontSize(Math.min(width, height))
  const strokeWidth = fontSize < 12 ? 1 : 1.2
  const diagonal = Math.ceil(Math.hypot(width, height)) + 40
  const repeats = Math.ceil((diagonal * 1.6) / (name.length * fontSize * 0.55 + fontSize)) + 2
  const groupTransform = `translate(${width / 2} ${height / 2}) rotate(${ROTATION})`

  const rows = useMemo(() => buildRows(diagonal, fontSize * LINE_HEIGHT_RATIO), [diagonal, fontSize])
  const repeatIndexes = useMemo(() => Array.from({ length: repeats }, (_, index) => index), [repeats])

  return (
    <Svg width={width} height={height} accessible={false} pointerEvents="none">
      <Rect width={width} height={height} fill={background} />
      <G transform={groupTransform} opacity={opacity}>
        {rows.map((row) => (
          <Text
            key={row.key}
            x={row.x}
            y={row.y}
            fontSize={fontSize}
            fontWeight="800"
            letterSpacing={fontSize * -0.01}
          >
            {repeatIndexes.map((index) => {
              const outlined = (index % 2 === 1) !== row.outlinedFirst

              return [
                outlined ? (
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
              ]
            })}
          </Text>
        ))}
      </G>
    </Svg>
  )
}

export default memo(QuickMealPattern)
