import { memo, useCallback } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Pill, SectionHeader } from '../../components/ui'
import { allergenShortLabel, type AllergenNamespace } from '@carrot/shared/utils/allergenKeys'
import { styles } from './styles'

interface AllergenChipProps {
  value: string
  label: string
  selected: boolean
  accessibilityLabel: string
  onToggle: (key: string) => void
}

const AllergenChip = memo(({ value, label, selected, accessibilityLabel, onToggle }: AllergenChipProps) => {
  const handlePress = useCallback(() => onToggle(value), [onToggle, value])

  return (
    <Pill size="lg" label={label} selected={selected} onPress={handlePress} accessibilityLabel={accessibilityLabel} />
  )
})

interface ChipGroupProps {
  title: string
  namespace: AllergenNamespace
  keys: string[]
  selected: string[]
  // Names the list the chips edit, when more than one list is on screen.
  listLabel?: string
  onToggle: (key: string) => void
}

const ChipGroup = ({ title, namespace, keys, selected, listLabel, onToggle }: ChipGroupProps) => {
  const { t } = useTranslation()

  return (
    <>
      <SectionHeader variant="caption" title={title} />
      <View style={styles.chips}>
        {keys.map((key) => {
          const label = allergenShortLabel(t, namespace, key)

          return (
            <AllergenChip
              key={key}
              value={key}
              label={label}
              accessibilityLabel={listLabel ? `${listLabel}: ${label}` : label}
              selected={selected.includes(key)}
              onToggle={onToggle}
            />
          )
        })}
      </View>
    </>
  )
}

export default memo(ChipGroup)
