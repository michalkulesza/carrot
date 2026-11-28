import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { taxonomyLabel } from '@carrot/shared/taxonomy'
import { selectionHaptic } from '../ui/haptics'
import type { TaxonomyOptionProps } from './optionShared'

type OptionPressParams = Pick<TaxonomyOptionProps, 'group' | 'slug' | 'onToggle'>
type OptionParams = OptionPressParams & Pick<TaxonomyOptionProps, 'count'>

export const useOptionPress = ({ group, slug, onToggle }: OptionPressParams) =>
  useCallback(() => {
    selectionHaptic()
    onToggle(group, slug)
  }, [onToggle, group, slug])

export const useOptionAccessibilityLabel = (label: string, count: number | undefined) => {
  const { t } = useTranslation()

  return count === undefined ? label : `${label}, ${t('browse.recipeCount', { count })}`
}

export const useTaxonomyOption = ({ group, slug, count, onToggle }: OptionParams) => {
  const { t } = useTranslation()

  const label = taxonomyLabel(t, group, slug)
  const accessibilityLabel = useOptionAccessibilityLabel(label, count)
  const handlePress = useOptionPress({ group, slug, onToggle })

  return { label, accessibilityLabel, handlePress }
}
