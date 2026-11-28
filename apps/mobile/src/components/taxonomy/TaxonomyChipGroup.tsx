import { memo, useCallback } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { GROUP_SLUGS, taxonomyLabel, type TaxonomyGroup } from '@carrot/shared/taxonomy'
import { AppText, Pill } from '../ui'
import { space } from '../../theme'

interface TaxonomyChipGroupProps {
  group: TaxonomyGroup
  selected: readonly string[]
  onToggle: (group: TaxonomyGroup, slug: string) => void
  counts?: Record<string, number>
  singleSelect?: boolean
  title?: string
  hint?: string
}

interface TaxonomyChipProps {
  group: TaxonomyGroup
  slug: string
  selected: boolean
  count?: number
  onToggle: (group: TaxonomyGroup, slug: string) => void
}

const TaxonomyChip = memo(({ group, slug, selected, count, onToggle }: TaxonomyChipProps) => {
  const { t } = useTranslation()

  const label = taxonomyLabel(t, group, slug)
  const accessibilityLabel = count === undefined ? label : `${label}, ${t('browse.recipeCount', { count })}`

  const handlePress = useCallback(() => onToggle(group, slug), [onToggle, group, slug])

  return (
    <Pill
      label={label}
      count={count}
      selected={selected}
      onPress={handlePress}
      accessibilityLabel={accessibilityLabel}
    />
  )
})

const TaxonomyChipGroup = ({
  group,
  selected,
  onToggle,
  counts,
  singleSelect = false,
  title,
  hint,
}: TaxonomyChipGroupProps) => (
  <View style={styles.section}>
    {title ? (
      <AppText variant="caption" tone="textSecondary" accessibilityRole="header">
        {title}
      </AppText>
    ) : null}
    {hint ? (
      <AppText variant="meta" tone="textSecondary">
        {hint}
      </AppText>
    ) : null}
    <View style={styles.chips} accessibilityRole={singleSelect ? 'radiogroup' : undefined}>
      {GROUP_SLUGS[group].map((slug) => {
        const isSelected = selected.includes(slug)
        const count = counts?.[slug]

        return (
          <TaxonomyChip
            key={slug}
            group={group}
            slug={slug}
            selected={isSelected}
            count={count}
            onToggle={onToggle}
          />
        )
      })}
    </View>
  </View>
)

const styles = StyleSheet.create({
  section: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})

export default memo(TaxonomyChipGroup)
