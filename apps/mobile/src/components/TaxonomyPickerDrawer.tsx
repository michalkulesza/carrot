import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  GROUP_SLUGS,
  SHEET_GROUP_ORDER,
  groupLabel,
  taxonomyLabel,
  taxonomySlugsFor,
  toggleTaxonomySlug,
  type RecipeTaxonomy,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import { SelectionChip, SelectionDrawer, SelectionRow, useDrawerSearch } from './SelectionDrawer'
import type { DrawerSection } from './SelectionDrawer'

type EditableGroup = Exclude<TaxonomyGroup, 'time'>

interface PickerItem {
  key: string
  group: EditableGroup
  slug: string
}

interface TaxonomyPickerDrawerProps {
  visible: boolean
  taxonomy: RecipeTaxonomy
  onChange: (taxonomy: RecipeTaxonomy) => void
  onClose: () => void
}

interface SelectedChipProps {
  itemKey: string
  label: string
  onRemove: (key: string) => void
}

const EDITABLE_GROUPS = SHEET_GROUP_ORDER.filter((group): group is EditableGroup => group !== 'time')

const getItemKey = (item: PickerItem) => item.key

const toItemKey = (group: EditableGroup, slug: string) => `${group}:${slug}`

const SelectedChip = ({ itemKey, label, onRemove }: SelectedChipProps) => {
  const { t } = useTranslation()

  const handleRemove = useCallback(() => onRemove(itemKey), [onRemove, itemKey])

  return <SelectionChip label={label} removeLabel={t('tags.removeTag', { name: label })} onRemove={handleRemove} />
}

export const TaxonomyPickerDrawer = ({ visible, taxonomy, onChange, onClose }: TaxonomyPickerDrawerProps) => {
  const { t } = useTranslation()
  const { query, setQuery, normalized } = useDrawerSearch()

  const selectedKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const group of EDITABLE_GROUPS) {
      for (const slug of taxonomySlugsFor(taxonomy, group)) keys.add(toItemKey(group, slug))
    }

    return keys
  }, [taxonomy])

  const sections = useMemo<DrawerSection<PickerItem>[]>(
    () =>
      EDITABLE_GROUPS.map((group) => ({
        key: group,
        title: groupLabel(t, group),
        data: GROUP_SLUGS[group]
          .filter((slug) => !normalized || taxonomyLabel(t, group, slug).toLowerCase().includes(normalized))
          .map((slug) => ({ key: toItemKey(group, slug), group, slug })),
      })).filter((section) => section.data.length > 0),
    [normalized, t],
  )

  const handleToggle = useCallback(
    (key: string) => {
      const [group, slug] = key.split(':') as [EditableGroup, string]
      onChange(toggleTaxonomySlug(taxonomy, group, slug))
    },
    [taxonomy, onChange],
  )

  const renderItem = useCallback(
    (item: PickerItem) => (
      <SelectionRow
        id={item.key}
        title={taxonomyLabel(t, item.group, item.slug)}
        selected={selectedKeys.has(item.key)}
        onToggle={handleToggle}
      />
    ),
    [selectedKeys, handleToggle, t],
  )

  const chips = useMemo(() => {
    if (selectedKeys.size === 0) return null

    return EDITABLE_GROUPS.flatMap((group) =>
      taxonomySlugsFor(taxonomy, group).map((slug) => (
        <SelectedChip
          key={toItemKey(group, slug)}
          itemKey={toItemKey(group, slug)}
          label={taxonomyLabel(t, group, slug)}
          onRemove={handleToggle}
        />
      )),
    )
  }, [selectedKeys, taxonomy, handleToggle, t])

  const search = useMemo(
    () => ({ value: query, onChange: setQuery, placeholder: t('common.search') }),
    [query, setQuery, t],
  )

  return (
    <SelectionDrawer<PickerItem>
      visible={visible}
      onDismiss={onClose}
      title={t('taxonomy.editTags')}
      search={search}
      chips={chips}
      sections={sections}
      renderItem={renderItem}
      keyExtractor={getItemKey}
      emptyLabel={t('tags.noMatchingTags')}
    />
  )
}
