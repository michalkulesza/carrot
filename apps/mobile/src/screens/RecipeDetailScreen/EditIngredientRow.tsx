import { memo, useCallback, useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import type { StructuredIngredient } from '@carrot/shared/utils/ingredientUtils'
import { lightHaptic } from '../../components/ui/haptics'
import { palette } from '../../theme'
import AllergenBadge from './AllergenBadge'
import { formatEditIngredientQuantity, type ReadingMetrics } from './helpers'
import type { AnchorRef } from './useScrollAnchor'
import { styles } from './styles'
import { READ_LEADING_WIDTH } from './ingredientRowLayout'

interface EditIngredientRowProps {
  ci: number
  ii: number
  ingredient: StructuredIngredient
  isLast: boolean
  checking: boolean
  metrics: ReadingMetrics
  // The amount was changed to something that is not a valid quantity: shown in red.
  qtyInvalid?: boolean
  onPress: (ci: number, ii: number) => void
  anchorRef?: AnchorRef
}

const CHEVRON_SIZE = 11
// Chevron box width (see styles.editRowChevron) plus a gap, so long names never run under it.
const CHEVRON_BOX_WIDTH = 12
const CHEVRON_GAP = 8
// Same leading width as the read row (its grocery animation sets this width too).
const LEADING_STYLE = [styles.readIngredientLeading, { width: READ_LEADING_WIDTH }]
const EDIT_BODY_STYLE = [styles.readIngredientBody, { paddingRight: CHEVRON_BOX_WIDTH + CHEVRON_GAP }]

// Lays out exactly like the read IngredientRow (same row, quantity, body and name styles and reading metrics).
const EditIngredientRow = ({ ci, ii, ingredient, isLast, checking, metrics, qtyInvalid = false, onPress, anchorRef }: EditIngredientRowProps) => {
  const { t } = useTranslation()
  const { fontSize, ingredientLineHeight } = metrics

  const quantity = useMemo(() => formatEditIngredientQuantity(ingredient, t), [ingredient, t])

  const handlePress = useCallback(() => {
    lightHaptic()
    onPress(ci, ii)
  }, [onPress, ci, ii])

  const rowStyle = useMemo(() => [styles.readIngredientRow, !isLast && styles.ingredientRowDivider], [isLast])
  const quantityStyle = useMemo(
    () => [
      styles.readIngredientQuantity,
      { fontSize, lineHeight: ingredientLineHeight },
      qtyInvalid && styles.ingredientQuantityInvalid,
    ],
    [fontSize, ingredientLineHeight, qtyInvalid],
  )
  const hasName = ingredient.name.length > 0
  const nameStyle = useMemo(
    () => [styles.ingredientName, { fontSize, lineHeight: ingredientLineHeight }, !hasName && styles.editIngredientPlaceholder],
    [fontSize, ingredientLineHeight, hasName],
  )
  const accessibilityLabel = [quantity, ingredient.name].filter(Boolean).join(' ') || t('recipes.editIngredient')

  return (
    <Pressable
      ref={anchorRef}
      collapsable={false}
      onPress={handlePress}
      style={rowStyle}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={t('recipes.editIngredient')}
    >
      <View style={LEADING_STYLE}>
        <Text style={quantityStyle} numberOfLines={3}>
          {quantity}
        </Text>
      </View>
      <View style={EDIT_BODY_STYLE}>
        <Text style={nameStyle}>{hasName ? ingredient.name : t('recipes.ingredientPlaceholder')}</Text>
        {checking ? <AllergenBadge accessibilityLabel={t('recipes.ingredientChecking')} checking /> : null}
      </View>
      <View style={styles.editRowChevron} pointerEvents="none">
        <SymbolView name="chevron.right" size={CHEVRON_SIZE} weight="semibold" tintColor={palette.textTertiary} />
      </View>
    </Pressable>
  )
}

export default memo(EditIngredientRow)
