import { memo, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { MacroStrip, type MacroStripItem } from '../../components/ui'
import EditTextInput from './EditTextInput'
import { sanitizeNumber, type EditDraft, type NutritionField } from './helpers'
import { styles } from './styles'

interface EditStatsGridProps {
  values: Pick<EditDraft, NutritionField>
  onChange: (field: NutritionField, value: string) => void
}

interface StatInputProps {
  field: NutritionField
  value: string
  accessibilityLabel: string
  onChange: (field: NutritionField, value: string) => void
}

const StatInput = ({ field, value, accessibilityLabel, onChange }: StatInputProps) => {
  const handleChange = useCallback((text: string) => onChange(field, sanitizeNumber(text)), [onChange, field])

  return (
    <EditTextInput
      style={styles.editStatInput}
      value={value}
      onChangeText={handleChange}
      keyboardType="number-pad"
      returnKeyType="done"
      autoCorrect={false}
      maxLength={5}
      placeholder="–"
      accessibilityLabel={accessibilityLabel}
    />
  )
}

// The same MacroStrip as the read form, with an input in place of each value.
const EditStatsGrid = ({ values, onChange }: EditStatsGridProps) => {
  const { t } = useTranslation()

  const items = useMemo<MacroStripItem[]>(() => {
    const cells = [
      { field: 'totalTimeMinutes', label: t('recipes.totalTime'), accessibilityLabel: t('recipes.totalTimeMinutes') },
      { field: 'kcal', label: t('recipes.colKcal'), accessibilityLabel: t('recipes.kcalPerServing') },
      { field: 'protein', label: t('recipes.protein'), accessibilityLabel: t('recipes.proteinPerServing') },
      { field: 'fat', label: t('recipes.fat'), accessibilityLabel: t('recipes.fatPerServing') },
      { field: 'carbs', label: t('recipes.carbs'), accessibilityLabel: t('recipes.carbsPerServing') },
    ] as const

    return cells.map(({ field, label, accessibilityLabel }) => ({
      key: field,
      label,
      value: null,
      valueNode: <StatInput field={field} value={values[field]} accessibilityLabel={accessibilityLabel} onChange={onChange} />,
    }))
  }, [values, onChange, t])

  return <MacroStrip items={items} missingValue="–" />
}

export default memo(EditStatsGrid)
