import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { useTranslation } from 'react-i18next'
import { SHOPPING_CATEGORIES, UNITS, type ShoppingCategory, type UnitSystem } from '@carrot/shared/types'
import {
  isValidQuantity,
  scaleBracketedEquivalent,
  stripBracketedEquivalent,
  type StructuredIngredient,
} from '@carrot/shared/utils/ingredientUtils'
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
  onChange: (ingredient: StructuredIngredient) => void
  onCategoryChange: (category: ShoppingCategory) => void
  onRemove: () => void
  // `revert` is the ingredient as it was when the sheet opened, set when the amount was left invalid.
  onDismiss: (revert?: StructuredIngredient) => void
}

interface ChipProps {
  label: string
  selected: boolean
  onPress: () => void
  boxStyle: StyleProp<ViewStyle>
  textStyle: StyleProp<TextStyle>
}

const Chip = ({ label, selected, onPress, boxStyle, textStyle }: ChipProps) => {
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
      accessibilityLabel={label}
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
          <View style={styles.displaysAsSpinner} />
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

// Captured when the sheet opens for an ingredient so repeated qty edits scale from the original, not compound.
interface ScaleSession {
  key: string | null
  qty: string
  name: string
  // False once the user edits the name or changes the unit: their edit wins.
  scaling: boolean
}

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
  onChange,
  onCategoryChange,
  onRemove,
  onDismiss,
}: IngredientEditSheetProps) => {
  const { t } = useTranslation()
  const lastIngredientRef = useRef(EMPTY_INGREDIENT)
  if (ingredient) lastIngredientRef.current = ingredient

  const shown = ingredient ?? lastIngredientRef.current

  const scaleRef = useRef<ScaleSession>({ key: null, qty: '', name: '', scaling: true })
  if (!visible || ingredient === null) {
    scaleRef.current.key = null
  } else if (scaleRef.current.key !== (targetKey ?? '')) {
    scaleRef.current = { key: targetKey ?? '', qty: ingredient.qty, name: ingredient.name, scaling: true }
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
    invalidQuantity: qtyInvalid,
    mode: unitMode,
    sourceUrl,
    stored: storedVariants,
    sessionKey: targetKey,
  })
  const previewLine = preview.kind === 'converted' ? preview.variant.line : ''
  const previewParts = useMemo(() => splitIngredient(previewLine, createUnitTranslator(t)), [previewLine, t])

  const handleQtyChange = useCallback(
    (qty: string) => {
      const session = scaleRef.current
      // An invalid or empty amount leaves the name as is; a valid one scales the original bracket.
      const canScale = session.scaling && qty.trim() !== '' && isValidQuantity(qty)
      const name = canScale ? scaleBracketedEquivalent(session.name, session.qty, qty) : shown.name
      onChange({ ...shown, qty, name })
    },
    [onChange, shown],
  )
  const handleDismiss = useCallback(() => {
    const session = scaleRef.current
    const latest = latestRef.current
    // key is null after Remove (or when closed), so a removed ingredient is never reverted first.
    const revert =
      session.key !== null && latest.qtyInvalid
        ? { ...latest.shown, qty: session.qty, name: session.scaling ? session.name : latest.shown.name }
        : undefined
    session.key = null
    onDismiss(revert)
  }, [onDismiss])
  const handleRemove = useCallback(() => {
    scaleRef.current.key = null
    onRemove()
  }, [onRemove])
  const handleQtyBlur = useCallback(() => {
    if (qtyInvalid) setQtyHintShown(true)
  }, [qtyInvalid])
  const handleNameChange = useCallback(
    (name: string) => {
      scaleRef.current.scaling = false
      onChange({ ...shown, name })
    },
    [onChange, shown],
  )
  const handleUnitSelect = useCallback(
    (unit: string) => {
      if (unit === shown.unit) return
      scaleRef.current.scaling = false
      onChange({ ...shown, unit, name: stripBracketedEquivalent(shown.name) })
    },
    [onChange, shown],
  )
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
          keyboardType="decimal-pad"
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
      {qtyHintShown && qtyInvalid ? <Text style={styles.editSheetQtyHint}>{t('recipes.edit.invalidQuantity')}</Text> : null}
      <ScrollView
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
