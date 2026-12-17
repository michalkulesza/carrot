import { memo, useCallback, useMemo } from 'react'
import { Pressable } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import ConvertedAmountBox from '../../components/ConvertedAmount/ConvertedAmountBox'
import { buildConvertedAmountInfo } from '../../components/ConvertedAmount/helpers'
import { CheckboxCircle } from '../../components/ui'
import AllergenBadge from './AllergenBadge'
import IngredientAllergenAction from './IngredientAllergenAction'
import IngredientLinkButton from './IngredientLinkButton'
import { useIngredientSwapActions } from './IngredientSwapContext'
import SwapChip from './SwapChip'
import SwapHighlight from './SwapHighlight'
import SwapNameBlock from './SwapNameBlock'
import { createUnitTranslator, splitIngredient, type IngredientEntry, type ReadingMetrics, type UnitView } from './helpers'
import { styles } from './styles'
import { isAppliedEntry, isSwappableEntry } from './swapHelpers'
import { useGroceryRowAnimation, type GroceryModeTransition } from './useGroceryRowAnimation'
import { useIngredientAllergenLabels, useLinkedAllergenText } from './useIngredientAllergenLabels'
import type { AnchorRef } from './useScrollAnchor'
import type { SwapRewrite } from './useSwapRewriteAnimation'

const ROW_CHECKBOX_SIZE = 26

interface IngredientRowProps {
  entry: IngredientEntry
  isLast: boolean
  groceryMode: boolean
  modeTransition: GroceryModeTransition
  selected: boolean
  onToggleSelected: (key: string) => void
  activeAllergens: string[]
  metrics: ReadingMetrics
  unitView: UnitView
  linkedRecipeTitle: string | undefined
  highlighted: boolean
  rewrite: SwapRewrite | undefined
  swapBusy: boolean
  anchorRef?: AnchorRef
}

const IngredientRow = ({
  entry,
  isLast,
  groceryMode,
  modeTransition,
  selected,
  onToggleSelected,
  activeAllergens,
  metrics,
  unitView,
  linkedRecipeTitle,
  highlighted,
  rewrite,
  swapBusy,
  anchorRef,
}: IngredientRowProps) => {
  const { t, i18n } = useTranslation()
  const swapActions = useIngredientSwapActions()

  const { key, ingredient, conversion, checking } = entry
  const { fontSize, ingredientLineHeight } = metrics

  const { quantity, name } = useMemo(
    () => splitIngredient(ingredient, createUnitTranslator(t)),
    [ingredient, t],
  )

  const applied = isAppliedEntry(entry)
  const swappable = isSwappableEntry(entry, activeAllergens)
  const swapRewrite = applied && rewrite?.direction === 'swap' ? rewrite : undefined
  const restoreRewrite = !applied && rewrite?.direction === 'restore' ? rewrite : undefined
  const needsAllergenLabels = swappable || applied || rewrite !== undefined
  const labels = useIngredientAllergenLabels(entry, name, needsAllergenLabels, activeAllergens)
  const linkedAllergenText = useLinkedAllergenText(entry, activeAllergens)
  const hasLink = Boolean(entry.linkedRecipeUrl)
  const swapDisabled = groceryMode || swapBusy || rewrite !== undefined

  const animation = useGroceryRowAnimation(modeTransition, groceryMode, selected)

  const { servingScale, unitSetting, showingOriginal } = unitView
  const convertedInfo = useMemo(
    () =>
      conversion
        ? buildConvertedAmountInfo({ conversion, quantity, name, servingScale, unitSetting, showingOriginal, locale: i18n.language })
        : null,
    [conversion, quantity, name, servingScale, unitSetting, showingOriginal, i18n.language],
  )

  const rowStyle = useMemo(
    () => [
      styles.readIngredientRow,
      !isLast && styles.ingredientRowDivider,
    ],
    [isLast],
  )
  const quantityStyle = useMemo(
    () => [
      styles.readIngredientQuantity,
      { fontSize, lineHeight: ingredientLineHeight },
      animation.quantityStyle,
    ],
    [fontSize, ingredientLineHeight, animation.quantityStyle],
  )
  const amountTextStyle = useMemo(
    () => ({ fontSize, lineHeight: ingredientLineHeight }),
    [fontSize, ingredientLineHeight],
  )
  const convertedWrapperStyle = useMemo(
    () => [styles.readIngredientAmountBox, animation.quantityStyle],
    [animation.quantityStyle],
  )
  const leadingStyle = useMemo(() => [styles.readIngredientLeading, animation.leadingStyle], [animation.leadingStyle])
  const bodyStyle = useMemo(() => [styles.readIngredientBody, animation.bodyStyle], [animation.bodyStyle])
  const checkboxStyle = useMemo(
    () => [styles.readIngredientCheckbox, animation.checkboxStyle],
    [animation.checkboxStyle],
  )
  const nameStyle = useMemo(
    () => [styles.ingredientName, { fontSize, lineHeight: ingredientLineHeight }, animation.contentStyle],
    [fontSize, ingredientLineHeight, animation.contentStyle],
  )
  const chipWrapperStyle = useMemo(() => [styles.swapChipFade, animation.chipStyle], [animation.chipStyle])
  const accessibilityState = useMemo(() => ({ checked: selected }), [selected])

  const handleToggleSelected = useCallback(() => onToggleSelected(key), [onToggleSelected, key])
  const handleOpenSwap = useCallback(() => swapActions.onOpenSwap(key), [swapActions, key])
  const handleUndoSwap = useCallback(() => swapActions.onUndoSwap(key), [swapActions, key])

  const swapChip = labels ? (
    <Animated.View style={chipWrapperStyle}>
      <SwapChip
        label={labels.swapChipLabel}
        highlighted={highlighted}
        accessibilityLabel={labels.swapChipAccessibility}
        disabled={swapDisabled}
        onPress={handleOpenSwap}
      />
    </Animated.View>
  ) : null

  const nameContent = labels ? (
    <SwapNameBlock
      name={name}
      nameStyle={nameStyle}
      applied={applied}
      swapRewrite={swapRewrite}
      restoreRewrite={restoreRewrite}
      originalName={labels.originalName}
      swapChipLabel={labels.swapChipLabel}
      swapDisabled={swapDisabled}
      onUndo={handleUndoSwap}
      restoreChip={swapChip}
    />
  ) : (
    <Animated.Text style={nameStyle}>{name}</Animated.Text>
  )

  const allergenAction =
    checking || (labels && !restoreRewrite) ? (
      <IngredientAllergenAction
        swappable={swappable}
        checking={checking}
        swapChip={swapChip}
        checkingLabel={t('recipes.ingredientChecking')}
      />
    ) : null

  return (
    <Pressable
      ref={anchorRef}
      collapsable={false}
      style={rowStyle}
      disabled={!groceryMode}
      onPress={handleToggleSelected}
      accessible={groceryMode}
      accessibilityRole={groceryMode ? 'checkbox' : undefined}
      accessibilityLabel={groceryMode ? ingredient : undefined}
      accessibilityState={groceryMode ? accessibilityState : undefined}
    >
      {highlighted ? <SwapHighlight /> : null}
      <Animated.View style={leadingStyle}>
        <Animated.View style={checkboxStyle} pointerEvents="none">
          <CheckboxCircle checked={selected} itemKey={key} size={ROW_CHECKBOX_SIZE} />
        </Animated.View>
        {convertedInfo ? (
          <Animated.View style={convertedWrapperStyle}>
            <ConvertedAmountBox info={convertedInfo} textStyle={amountTextStyle} inactive={groceryMode} />
          </Animated.View>
        ) : (
          <Animated.Text style={quantityStyle} numberOfLines={3}>
            {quantity}
          </Animated.Text>
        )}
      </Animated.View>
      <Animated.View style={bodyStyle}>
        {nameContent}
        {linkedAllergenText ? (
          <AllergenBadge label={linkedAllergenText} accessibilityLabel={linkedAllergenText} />
        ) : null}
        {allergenAction}
      </Animated.View>
      {hasLink ? (
        <IngredientLinkButton
          entry={entry}
          linkedRecipeTitle={linkedRecipeTitle}
          hidden={groceryMode}
          columnAnimatedStyle={animation.linkColumnStyle}
          buttonAnimatedStyle={animation.linkStyle}
        />
      ) : null}
    </Pressable>
  )
}

export default memo(IngredientRow)
