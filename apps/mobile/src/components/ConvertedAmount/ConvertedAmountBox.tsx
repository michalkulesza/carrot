import { memo, useCallback, useMemo } from 'react'
import { Pressable, Text, type StyleProp, type TextStyle } from 'react-native'
import { useTranslation } from 'react-i18next'
import { lightHaptic } from '../ui/haptics'
import { useConvertedAmountActions } from './ConvertedAmountProvider'
import type { ConvertedAmountInfo } from './helpers'
import { styles } from './styles'

const BOX_HIT_SLOP = { top: 9, bottom: 9, left: 8, right: 8 }

interface ConvertedAmountBoxProps {
  info: ConvertedAmountInfo
  textStyle?: StyleProp<TextStyle>
  struck?: boolean
  inactive?: boolean
}

const ConvertedAmountBox = ({ info, textStyle, struck, inactive = false }: ConvertedAmountBoxProps) => {
  const { t } = useTranslation()
  const { open } = useConvertedAmountActions()

  const { showingOriginal, amount, originalAmount } = info
  const accessibilityLabel = t(showingOriginal ? 'conversion.a11yOriginal' : 'conversion.a11yConverted', {
    original: originalAmount,
  })

  const approxStyle = useMemo(() => [styles.approx, textStyle], [textStyle])
  const amountStyle = useMemo(
    () => [styles.boxText, textStyle, struck && { textDecorationLine: 'line-through' as const }],
    [textStyle, struck],
  )

  const handlePress = useCallback(() => {
    lightHaptic()
    open(info)
  }, [open, info])

  return (
    <Pressable
      style={styles.box}
      hitSlop={BOX_HIT_SLOP}
      onPress={handlePress}
      disabled={inactive}
      pointerEvents={inactive ? 'none' : 'auto'}
      accessible={!inactive}
      accessibilityRole={inactive ? undefined : 'button'}
      accessibilityLabel={inactive ? undefined : accessibilityLabel}
    >
      {showingOriginal ? null : <Text style={approxStyle}>≈</Text>}
      <Text style={amountStyle}>{amount}</Text>
    </Pressable>
  )
}

export default memo(ConvertedAmountBox)
