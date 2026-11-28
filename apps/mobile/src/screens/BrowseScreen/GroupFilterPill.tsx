import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { groupLabel, pillLabel, type TaxonomyGroup } from '@carrot/shared/taxonomy'
import { FilterPill } from '../../components/ui'
import { useMotion } from '../../theme'

interface GroupFilterPillProps {
  group: TaxonomyGroup
  selected: readonly string[]
  onOpen: (group: TaxonomyGroup) => void
  onClear: (group: TaxonomyGroup) => void
}

const GroupFilterPill = ({ group, selected, onOpen, onClear }: GroupFilterPillProps) => {
  const { t } = useTranslation()
  const motion = useMotion()

  const name = groupLabel(t, group)
  const isActive = selected.length > 0
  const { joined, counted } = pillLabel(t, group, selected)

  const handlePress = useCallback(() => onOpen(group), [onOpen, group])
  const handleClear = useCallback(() => onClear(group), [onClear, group])

  return (
    <FilterPill
      label={isActive ? joined : name}
      fallbackLabel={isActive ? counted : undefined}
      active={isActive}
      trailing={isActive ? 'clear' : 'chevron'}
      onPress={handlePress}
      onClear={handleClear}
      clearLabel={t('browse.clearCategory', { name })}
      accessibilityLabel={name}
      entering={motion.fade}
      exiting={motion.exiting}
    />
  )
}

const areEqual = (previous: GroupFilterPillProps, next: GroupFilterPillProps) =>
  previous.group === next.group &&
  previous.onOpen === next.onOpen &&
  previous.onClear === next.onClear &&
  previous.selected.join('|') === next.selected.join('|')

export default memo(GroupFilterPill, areEqual)
