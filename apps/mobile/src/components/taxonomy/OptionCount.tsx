import type { StyleProp, TextStyle } from 'react-native'
import type { PaletteKey, TypographyVariant } from '../../theme'
import { AppText } from '../ui'

interface OptionCountProps {
  count: number | undefined
  variant?: TypographyVariant
  tone?: PaletteKey
  style?: StyleProp<TextStyle>
}

const OptionCount = ({ count, variant = 'tileMeta', tone = 'textSecondary', style }: OptionCountProps) => {
  if (count === undefined) return null

  return (
    <AppText variant={variant} tone={tone} tabular style={style}>
      {count}
    </AppText>
  )
}

export default OptionCount
