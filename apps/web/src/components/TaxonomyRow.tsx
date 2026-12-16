import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  GROUP_SLUGS,
  SHEET_GROUP_ORDER,
  groupLabel,
  taxonomyEntries,
  taxonomyLabel,
  taxonomySlugsFor,
  toggleTaxonomySlug,
  type RecipeTaxonomy,
  type TaxonomyEntry,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import ContextMenu from './ContextMenu'
import type { ContextMenuEntry } from './ContextMenu/types'
import { useMenuTrigger } from './ContextMenu/useMenuTrigger'
import { FOCUS_RING } from '../utils/focusRing'

type EditableGroup = Exclude<TaxonomyGroup, 'time'>

interface TaxonomyRowProps {
  taxonomy: RecipeTaxonomy
  onChange?: (taxonomy: RecipeTaxonomy) => void
}

interface TaxonomyPillProps {
  entry: TaxonomyEntry
  onRemove?: (group: EditableGroup, slug: string) => void
}

const EDITABLE_GROUPS = SHEET_GROUP_ORDER.filter(
  (group): group is EditableGroup => group !== 'time'
)

const TaxonomyPill = ({ entry, onRemove }: TaxonomyPillProps) => {
  const { t } = useTranslation()
  const label = taxonomyLabel(t, entry.group, entry.slug)
  const handleRemove = useCallback(
    () => onRemove?.(entry.group, entry.slug),
    [onRemove, entry]
  )

  return (
    <span className="inline-flex items-center gap-0.5 text-xs font-medium px-2 py-0.5 rounded-full bg-action-tint border border-action-ink text-action-tint-ink">
      {label}
      {onRemove && (
        <button
          type="button"
          onClick={handleRemove}
          // The ::before widens the hit area to 24px (WCAG 2.5.8) without changing the pill's size.
          className={`relative ml-0.5 cursor-pointer rounded-sm leading-none text-action-ink hover:text-action-tint-ink transition-colors motion-reduce:transition-none before:absolute before:-inset-x-2 before:-inset-y-1 before:content-[''] ${FOCUS_RING}`}
          aria-label={t('tags.removeTag', { name: label })}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </span>
  )
}

const MENU_WIDTH = 260

const TaxonomyRow = ({ taxonomy, onChange }: TaxonomyRowProps) => {
  const { t } = useTranslation()
  const { anchor, isOpen: editorOpen, close, triggerProps } = useMenuTrigger()
  const entries = taxonomyEntries(taxonomy)

  const handleToggle = useCallback(
    (group: EditableGroup, slug: string) =>
      onChange?.(toggleTaxonomySlug(taxonomy, group, slug)),
    [onChange, taxonomy]
  )

  // Every group is a titled section of tick rows that stay open, so several tags can be picked.
  const menuItems = useMemo<ContextMenuEntry[]>(
    () =>
      EDITABLE_GROUPS.flatMap((group, index) => {
        const selected = taxonomySlugsFor(taxonomy, group)

        return [
          ...(index > 0
            ? [{ id: `${group}-separator`, separator: true as const }]
            : []),
          {
            id: `${group}-title`,
            sectionTitle: groupLabel(t, group),
            message: group === 'diet' ? t('taxonomy.allergyHint') : undefined,
          },
          ...GROUP_SLUGS[group].map((slug) => ({
            id: `${group}:${slug}`,
            label: taxonomyLabel(t, group, slug),
            checked: selected.includes(slug),
            selection: 'checkbox' as const,
            keepOpen: true,
            onSelect: () => handleToggle(group, slug),
          })),
        ]
      }),
    [taxonomy, t, handleToggle]
  )

  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      {entries.length === 0 && (
        <span className="text-xs text-ink-tertiary italic">
          {t('taxonomy.noTags')}
        </span>
      )}
      {entries.map((entry) => (
        <TaxonomyPill
          key={`${entry.group}:${entry.slug}`}
          entry={entry}
          onRemove={onChange ? handleToggle : undefined}
        />
      ))}

      {onChange && (
        <>
          <button
            type="button"
            {...triggerProps}
            className="relative inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-control-hover text-xs font-bold text-ink-secondary transition-colors before:absolute before:-inset-0.5 before:content-[''] hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action motion-reduce:transition-none"
            aria-label={t('taxonomy.editTags')}
          >
            <span aria-hidden="true">+</span>
          </button>
          {editorOpen && anchor && (
            <ContextMenu
              items={menuItems}
              anchor={anchor}
              ariaLabel={t('taxonomy.editTags')}
              width={MENU_WIDTH}
              placement="below-start"
              onClose={close}
            />
          )}
        </>
      )}
    </div>
  )
}

export default TaxonomyRow
