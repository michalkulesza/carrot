import { memo, useCallback, useMemo, useRef } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native'
import { useTranslation } from 'react-i18next'
import { SHOPPING_CATEGORIES, UNITS, type ShoppingCategory, type UnitSystem } from '@carrot/shared/types'
import type { StructuredIngredient } from '@carrot/shared/utils/ingredientUtils'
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
  onDismiss: () => void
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

const IngredientEditSheet = ({
  visible,
  ingredient,
  category,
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

  // Hooks run here, outside EditSheet: its children are portaled above the API client provider.
  const preview = useUnitPreview({
    active: visible && ingredient !== null,
    line: toIngredientLine(shown),
    mode: unitMode,
    sourceUrl,
    stored: storedVariants,
    sessionKey: targetKey,
  })
  const previewLine = preview.kind === 'converted' ? preview.variant.line : ''
  const previewParts = useMemo(() => splitIngredient(previewLine, createUnitTranslator(t)), [previewLine, t])

  const handleQtyChange = useCallback((qty: string) => onChange({ ...shown, qty }), [onChange, shown])
  const handleNameChange = useCallback((name: string) => onChange({ ...shown, name }), [onChange, shown])
  const handleUnitSelect = useCallback((unit: string) => onChange({ ...shown, unit }), [onChange, shown])

  return (
    <EditSheet
      visible={visible}
      title={t('recipes.editIngredient')}
      removeLabel={t('addRecipe.removeIngredient')}
      canRemove={canRemove}
      onRemove={onRemove}
      onDismiss={onDismiss}
    >
      <View style={styles.editSheetRow}>
        <EditSheetInput
          style={styles.editSheetQtyInput}
          value={shown.qty}
          onChangeText={handleQtyChange}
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
