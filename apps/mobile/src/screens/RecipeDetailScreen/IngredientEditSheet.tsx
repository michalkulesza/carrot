import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Feather } from '@expo/vector-icons'
import {
  SHOPPING_CATEGORIES,
  UNITS,
  type ShoppingCategory,
  type StatedEquivalent,
  type UnitSystem,
} from '@carrot/shared/types'
import { applyFractionChip, isValidQuantity, QUANTITY_FRACTION_CHIPS, type StructuredIngredient } from '@carrot/shared/utils/ingredientUtils'
import { formatStatedEquivalentLine, updateStatedEquivalent } from '@carrot/shared/utils/statedEquivalents'
import { lightHaptic } from '../../components/ui/haptics'
import { palette } from '../../theme'
import EditSheet from './EditSheet'
import EditSheetInput from './EditSheetInput'
import { createUnitTranslator, splitIngredient } from './helpers'
import { styles } from './styles'
import { toIngredientLine, useUnitPreview, type StoredVariants, type UnitPreviewState } from './useUnitPreview'

interface IngredientEditSheetProps {
  visible: boolean
  ingredient: StructuredIngredient | null
  category: ShoppingCategory
  // The amount the ingredient started with; an unchanged amount is never flagged as invalid.
  originalQty?: string
  canRemove: boolean
  // The user's unit system for this recipe ('original' hides the "Displays as" row).
  unitMode: UnitSystem
  // Identifies the edited ingredient so the preview's last value resets when another one is opened.
  targetKey?: string | null
  sourceUrl: string | null
  // Stored variants of the edited ingredient's component, by original line; null when the recipe has none.
  storedVariants: StoredVariants | null
  // The recipe's own metric amount for this ingredient ("From recipe: ½ cup = 60 ml"); null when none.
  statedEquivalent: StatedEquivalent | null
  // `statedEquivalent` is what the edit leaves of the recipe's metric amount (kept, rescaled or dropped).
  onChange: (ingredient: StructuredIngredient, statedEquivalent: StatedEquivalent | null) => void
  onClearStatedEquivalent: () => void
  onCategoryChange: (category: ShoppingCategory) => void
  onRemove: () => void
  // `revert` is the ingredient and its recipe metric amount as they were when the sheet opened, set when the amount
  // was left invalid.
  onDismiss: (revert?: { ingredient: StructuredIngredient; statedEquivalent: StatedEquivalent | null }) => void
}

interface ChipProps {
  label: string
  accessibilityLabel?: string
  selected: boolean
  onPress: () => void
  boxStyle: StyleProp<ViewStyle>
  textStyle: StyleProp<TextStyle>
}

const Chip = ({ label, accessibilityLabel, selected, onPress, boxStyle, textStyle }: ChipProps) => {
  const handlePress = useCallback(() => {
    lightHaptic()
    onPress()
  }, [onPress])

  const surfaceStyle = selected ? styles.chipSelected : styles.chipUnselected
  const labelStyle = selected ? styles.chipTextSelected : styles.chipTextUnselected

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={4}
      style={[boxStyle, surfaceStyle]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
    >
      <Text style={[textStyle, labelStyle]}>{label}</Text>
    </Pressable>
  )
}

interface UnitChipProps {
  unit: string
  label: string
  selected: boolean
  onSelect: (unit: string) => void
}

const UnitChip = ({ unit, label, selected, onSelect }: UnitChipProps) => {
  const handlePress = useCallback(() => onSelect(unit), [onSelect, unit])

  return (
    <Chip label={label} selected={selected} onPress={handlePress} boxStyle={styles.unitChip} textStyle={styles.unitChipText} />
  )
}

interface FractionChipProps {
  glyph: string
  value: string
  accessibilityLabel: string
  onSelect: (fraction: string) => void
}

const FractionChip = ({ glyph, value, accessibilityLabel, onSelect }: FractionChipProps) => {
  const handlePress = useCallback(() => onSelect(value), [onSelect, value])

  return (
    <Chip
      label={glyph}
      accessibilityLabel={accessibilityLabel}
      selected={false}
      onPress={handlePress}
      boxStyle={styles.unitChip}
      textStyle={styles.unitChipText}
    />
  )
}

interface AisleChipProps {
  category: ShoppingCategory
  label: string
  selected: boolean
  onSelect: (category: ShoppingCategory) => void
}

const AisleChip = ({ category, label, selected, onSelect }: AisleChipProps) => {
  const handlePress = useCallback(() => onSelect(category), [onSelect, category])

  return (
    <Chip label={label} selected={selected} onPress={handlePress} boxStyle={styles.aisleChip} textStyle={styles.aisleChipText} />
  )
}

interface DisplaysAsValueProps {
  preview: UnitPreviewState
  quantity: string
  name: string
  convertingLabel: string
  failedLabel: string
}

const ChipSpinner = () => (
  <View style={styles.displaysAsSpinner}>
    <ActivityIndicator size="small" color={palette.ink} style={styles.displaysAsSpinnerIndicator} />
  </View>
)

const DisplaysAsValue = ({ preview, quantity, name, convertingLabel, failedLabel }: DisplaysAsValueProps) => {
  if (preview.kind === 'hidden') return null
  if (preview.kind === 'invalid') {
    return (
      <View style={styles.displaysAsLine}>
        <View style={[styles.displaysAsChip, styles.displaysAsInvalidChip]}>
          <Text style={styles.displaysAsChipText}>?</Text>
        </View>
      </View>
    )
  }
  if (preview.kind === 'failed') {
    return (
      <View style={styles.displaysAsLine}>
        <Text style={styles.displaysAsStatus}>{failedLabel}</Text>
      </View>
    )
  }
  if (preview.kind === 'converting') {
    return (
      <View style={styles.displaysAsLine}>
        <View style={styles.displaysAsChip}>
          <ChipSpinner />
          <Text style={styles.displaysAsChipText}>{convertingLabel}</Text>
        </View>
      </View>
    )
  }

  const showChip = preview.loading || preview.variant.conversion !== null

  return (
    <View style={styles.displaysAsLine}>
      {showChip ? (
        <View style={styles.displaysAsChip}>
          {preview.loading ? <ChipSpinner /> : <Text style={styles.displaysAsApprox}>≈</Text>}
          <Text style={styles.displaysAsChipText}>{quantity}</Text>
        </View>
      ) : (
        <Text style={styles.displaysAsText}>{quantity}</Text>
      )}
      <Text style={styles.displaysAsName}>{name}</Text>
    </View>
  )
}

const EMPTY_INGREDIENT: StructuredIngredient = { qty: '', unit: '', name: '' }
// Wait this long after the last keystroke before showing the invalid-amount hint.
const QTY_HINT_DELAY_MS = 600

// Captured when the sheet opens for an ingredient: the revert target, and the baseline the edit rules run from so that
// typing a different word and back, or switching unit and back, restores the recipe's metric amount.
interface EditSession {
  key: string | null
  ingredient: StructuredIngredient
  statedEquivalent: StatedEquivalent | null
  // The opening amount, or null once the user removed the link with the × button.
  baseEquivalent: StatedEquivalent | null
}

const NO_SESSION: EditSession = { key: null, ingredient: EMPTY_INGREDIENT, statedEquivalent: null, baseEquivalent: null }

const IngredientEditSheet = ({
  visible,
  ingredient,
  category,
  originalQty = '',
  canRemove,
  unitMode,
  targetKey = null,
  sourceUrl,
  storedVariants,
  statedEquivalent,
  onChange,
  onClearStatedEquivalent,
  onCategoryChange,
  onRemove,
  onDismiss,
}: IngredientEditSheetProps) => {
  const { t, i18n } = useTranslation()
  const lastIngredientRef = useRef(EMPTY_INGREDIENT)
  if (ingredient) lastIngredientRef.current = ingredient

  const shown = ingredient ?? lastIngredientRef.current

  const sessionRef = useRef<EditSession>(NO_SESSION)
  if (!visible || ingredient === null) {
    sessionRef.current = NO_SESSION
  } else if (sessionRef.current.key !== (targetKey ?? '')) {
    sessionRef.current = {
      key: targetKey ?? '',
      ingredient,
      statedEquivalent,
      baseEquivalent: statedEquivalent,
    }
  }

  const qtyInvalid = shown.qty !== originalQty && !isValidQuantity(shown.qty)
  const latestRef = useRef({ shown, qtyInvalid })
  latestRef.current = { shown, qtyInvalid }
  const [qtyHintShown, setQtyHintShown] = useState(false)
  useEffect(() => {
    setQtyHintShown(false)
    if (!qtyInvalid) return

    const timer = setTimeout(() => setQtyHintShown(true), QTY_HINT_DELAY_MS)

    return () => clearTimeout(timer)
  }, [qtyInvalid, shown.qty, targetKey])

  // Hooks run here, outside EditSheet: its children are portaled above the API client provider.
  const preview = useUnitPreview({
    active: visible && ingredient !== null,
    line: toIngredientLine(shown),
    ingredient: shown,
    statedEquivalent,
    invalidQuantity: qtyInvalid,
    mode: unitMode,
    sourceUrl,
    stored: storedVariants,
    sessionKey: targetKey,
  })
  const previewLine = preview.kind === 'converted' ? preview.variant.line : ''
  const previewParts = useMemo(() => splitIngredient(previewLine, createUnitTranslator(t)), [previewLine, t])

  // The edit rules run from the ingredient as it was when the sheet opened, so the result never depends on the
  // order or number of keystrokes.
  const applyChange = useCallback(
    (next: StructuredIngredient) => {
      const session = sessionRef.current
      const equivalent =
        session.key !== null ? updateStatedEquivalent(session.baseEquivalent, session.ingredient, next) : statedEquivalent
      onChange(next, equivalent)
    },
    [onChange, statedEquivalent],
  )
  const handleQtyChange = useCallback((qty: string) => applyChange({ ...shown, qty }), [applyChange, shown])
  const handleDismiss = useCallback(() => {
    const session = sessionRef.current
    const latest = latestRef.current
    // key is null after Remove (or when closed), so a removed ingredient is never reverted first.
    const revert =
      session.key !== null && latest.qtyInvalid
        ? {
            ingredient: { ...latest.shown, qty: session.ingredient.qty },
            statedEquivalent: session.statedEquivalent,
          }
        : undefined
    sessionRef.current = NO_SESSION
    onDismiss(revert)
  }, [onDismiss])
  const handleRemove = useCallback(() => {
    sessionRef.current = NO_SESSION
    onRemove()
  }, [onRemove])
  const handleQtyBlur = useCallback(() => {
    if (qtyInvalid) setQtyHintShown(true)
  }, [qtyInvalid])
  // Pure function of the current quantity, so a repeated or rapid tap converges on the same text.
  const handleFractionSelect = useCallback(
    (fraction: string) => {
      const qty = applyFractionChip(shown.qty, fraction)
      if (qty !== shown.qty) applyChange({ ...shown, qty })
    },
    [applyChange, shown],
  )
  const handleNameChange = useCallback((name: string) => applyChange({ ...shown, name }), [applyChange, shown])
  const handleUnitSelect = useCallback(
    (unit: string) => {
      if (unit === shown.unit) return
      applyChange({ ...shown, unit })
    },
    [applyChange, shown],
  )
  // Safe to tap repeatedly: it only ever sets the link to none.
  const handleClearEquivalent = useCallback(() => {
    if (!statedEquivalent) return
    lightHaptic()
    sessionRef.current = { ...sessionRef.current, baseEquivalent: null }
    onClearStatedEquivalent()
  }, [statedEquivalent, onClearStatedEquivalent])
  const unitTranslator = useMemo(() => createUnitTranslator(t), [t])
  const fromRecipeLine = statedEquivalent
    ? formatStatedEquivalentLine({
        label: t('recipes.edit.fromRecipe'),
        ingredient: shown,
        equivalent: statedEquivalent,
        translateUnit: unitTranslator,
        locale: i18n.language,
      })
    : null
  const qtyInputStyle = useMemo(
    () => [styles.editSheetQtyInput, qtyHintShown && qtyInvalid && styles.editSheetInputInvalid],
    [qtyHintShown, qtyInvalid],
  )

  return (
    <EditSheet
      visible={visible}
      title={t('recipes.editIngredient')}
      removeLabel={t('addRecipe.removeIngredient')}
      canRemove={canRemove}
      onRemove={handleRemove}
      onDismiss={handleDismiss}
    >
      <View style={styles.editSheetRow}>
        <EditSheetInput
          style={qtyInputStyle}
          value={shown.qty}
          onChangeText={handleQtyChange}
          onBlur={handleQtyBlur}
          placeholder={t('recipes.qtyPlaceholder')}
          keyboardType="numbers-and-punctuation"
          returnKeyType="done"
          autoCorrect={false}
          textContentType="none"
          accessibilityLabel={t('units.qtyLabel')}
        />
        <EditSheetInput
          style={styles.editSheetNameInput}
          value={shown.name}
          multiline
          submitBehavior="blurAndSubmit"
          onChangeText={handleNameChange}
          placeholder={t('recipes.ingredientPlaceholder')}
          keyboardType="default"
          returnKeyType="done"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="none"
          accessibilityLabel={t('addRecipe.ingredientName')}
        />
      </View>
      <View style={styles.fractionChipRow}>
        {QUANTITY_FRACTION_CHIPS.map(({ glyph, value }) => (
          <FractionChip
            key={value}
            glyph={glyph}
            value={value}
            accessibilityLabel={t('recipes.edit.addFraction', { fraction: value })}
            onSelect={handleFractionSelect}
          />
        ))}
      </View>
      {qtyHintShown && qtyInvalid ? <Text style={styles.editSheetQtyHint}>{t('recipes.edit.invalidQuantity')}</Text> : null}
      <ScrollView
        scrollsToTop={false}
        horizontal
        style={styles.unitChipScroll}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.unitChipRow}
      >
        <UnitChip unit="" label={t('units.none')} selected={shown.unit === ''} onSelect={handleUnitSelect} />
        {UNITS.map((unit) => (
          <UnitChip key={unit} unit={unit} label={t(`units.${unit}`)} selected={shown.unit === unit} onSelect={handleUnitSelect} />
        ))}
      </ScrollView>
      {preview.kind !== 'hidden' ? (
        <View style={styles.displaysAsBlock}>
          <Text style={styles.aisleLabel}>{t('recipes.edit.displaysAs')}</Text>
          <DisplaysAsValue
            preview={preview}
            quantity={previewParts.quantity}
            name={previewParts.name}
            convertingLabel={t('recipes.edit.converting')}
            failedLabel={t('recipes.edit.cantConvert')}
          />
        </View>
      ) : null}
      {fromRecipeLine ? (
        <View style={styles.recipeConversionRow}>
          <Text style={styles.recipeConversionText}>{fromRecipeLine}</Text>
          <Pressable
            onPress={handleClearEquivalent}
            hitSlop={6}
            style={styles.recipeConversionRemove}
            accessibilityRole="button"
            accessibilityLabel={t('recipes.edit.removeRecipeConversion')}
          >
            <Feather name="x" size={16} color={palette.textTertiary} />
          </Pressable>
        </View>
      ) : null}
      <Text style={styles.aisleLabel}>{t('recipes.shoppingAisle')}</Text>
      <View style={styles.aisleChips}>
        {SHOPPING_CATEGORIES.map((option) => (
          <AisleChip
            key={option}
            category={option}
            label={t(`shoppingList.categories.${option}`)}
            selected={category === option}
            onSelect={onCategoryChange}
          />
        ))}
      </View>
    </EditSheet>
  )
}

export default memo(IngredientEditSheet)
