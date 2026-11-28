import { memo, useCallback, useMemo, type ReactElement } from 'react'
import { MenuView } from '@react-native-menu/menu'
import type { MenuAction, NativeActionEvent } from '@react-native-menu/menu'
import { useTranslation } from 'react-i18next'
import * as Haptics from 'expo-haptics'
import { GROUP_SLUGS, groupLabel, taxonomyLabel, type TaxonomyGroup } from '@carrot/shared/taxonomy'
import { FilterPill } from '../../components/ui'

interface CategoryFilterChipProps {
  group: TaxonomyGroup
  selected: readonly string[]
  onToggle: (group: TaxonomyGroup, slug: string) => void
  onClearGroup: (group: TaxonomyGroup) => void
}

const CategoryFilterChip = ({ group, selected, onToggle, onClearGroup }: CategoryFilterChipProps) => {
  const { t } = useTranslation()

  const categoryLabel = groupLabel(t, group)
  const isActive = selected.length > 0
  const extraCount = selected.length - 1
  const activeLabel = isActive ? taxonomyLabel(t, group, selected[0]) : categoryLabel
  const label = extraCount > 0 ? `${activeLabel} +${extraCount}` : activeLabel

  const actions = useMemo<MenuAction[]>(
    () =>
      GROUP_SLUGS[group].map((slug) => ({
        id: slug,
        title: taxonomyLabel(t, group, slug),
        state: (selected.includes(slug) ? 'on' : 'off') as 'on' | 'off',
      })),
    [group, selected, t],
  )

  const handleOpenMenu = useCallback(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), [])

  const handlePressAction = useCallback(
    ({ nativeEvent }: NativeActionEvent) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)
      onToggle(group, nativeEvent.event)
    },
    [group, onToggle],
  )

  const handleClear = useCallback(() => onClearGroup(group), [group, onClearGroup])

  const wrapLabel = useCallback(
    (content: ReactElement) => (
      <MenuView title={categoryLabel} actions={actions} onOpenMenu={handleOpenMenu} onPressAction={handlePressAction}>
        {content}
      </MenuView>
    ),
    [actions, categoryLabel, handleOpenMenu, handlePressAction],
  )

  return (
    <FilterPill
      label={label}
      active={isActive}
      trailing={isActive ? 'clear' : 'chevron'}
      onClear={handleClear}
      clearLabel={t('browse.clearCategory', { name: categoryLabel })}
      accessibilityLabel={categoryLabel}
      wrapLabel={wrapLabel}
    />
  )
}

export default memo(CategoryFilterChip)
