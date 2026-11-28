import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { groupLabel, pillLabel, type TaxonomyGroup } from '@carrot/shared/taxonomy'
import { FilterPill } from '../../components/ui'
import { useMotion } from '../../theme'

interface GroupFilterPillProps {
  group: TaxonomyGroup
  selected: readonly string[]
  onOpen: (group: TaxonomyGroup) => void
}

const GroupFilterPill = ({ group, selected, onOpen }: GroupFilterPillProps) => {
  const { t } = useTranslation()
  const motion = useMotion()

  const name = groupLabel(t, group)
  const isActive = selected.length > 0
  const { joined, counted } = pillLabel(t, group, selected)
  const accessibilityLabel = isActive ? `${name}, ${joined}` : name

  const handlePress = useCallback(() => onOpen(group), [onOpen, group])

  return (
    <FilterPill
      label={isActive ? joined : name}
      fallbackLabel={isActive ? counted : undefined}
      active={isActive}
      trailing="chevron"
      onPress={handlePress}
      accessibilityLabel={accessibilityLabel}
      entering={motion.fade}
      exiting={motion.exiting}
    />
  )
}

const areSelectedEqual = (previous: readonly string[], next: readonly string[]) =>
  previous.length === next.length && previous.every((slug, index) => slug === next[index])

const areEqual = (previous: GroupFilterPillProps, next: GroupFilterPillProps) =>
  previous.group === next.group &&
  previous.onOpen === next.onOpen &&
  areSelectedEqual(previous.selected, next.selected)

export default memo(GroupFilterPill, areEqual)
