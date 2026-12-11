import { memo, useCallback } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import type { BuyAgainSuggestion } from '@carrot/shared/types'
import { AppText } from '../../components/ui'
import { lightHaptic } from '../../components/ui/haptics'
import { palette } from '../../theme'

interface BuyAgainChipProps {
  suggestion: BuyAgainSuggestion
  instant: boolean
  onAdd: (suggestion: BuyAgainSuggestion) => void
}

const CHIP_HEIGHT = 36
const CHIP_RADIUS = 18
const CHIP_PADDING_X = 14
const CHIP_GAP = 6
const LAYOUT = LinearTransition.duration(220)
const EXIT = FadeOut.duration(160)

const BuyAgainChip = ({ suggestion, instant, onAdd }: BuyAgainChipProps) => {
  const { t } = useTranslation()

  const handlePress = useCallback(() => {
    lightHaptic()
    onAdd(suggestion)
  }, [onAdd, suggestion])

  return (
    <Animated.View layout={instant ? undefined : LAYOUT} exiting={instant ? undefined : EXIT}>
      <Pressable
        style={styles.chip}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={t('shoppingList.buyAgain.addChip', { name: suggestion.name })}
      >
        <AppText variant="subtitle" tone="action" style={styles.plus}>+</AppText>
        <AppText variant="subtitle" style={styles.name} numberOfLines={1}>{suggestion.name}</AppText>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  chip: {
    height: CHIP_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: CHIP_GAP,
    paddingHorizontal: CHIP_PADDING_X,
    borderRadius: CHIP_RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.outlineSubtle,
    backgroundColor: palette.background,
    maxWidth: '100%',
  },
  plus: { fontWeight: '700' },
  name: { fontWeight: '500', flexShrink: 1 },
})

export default memo(BuyAgainChip)
