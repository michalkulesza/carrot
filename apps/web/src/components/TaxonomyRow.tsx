import { AnimatePresence } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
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
import PopupSurface from './PopupSurface'

type EditableGroup = Exclude<TaxonomyGroup, 'time'>

interface TaxonomyRowProps {
  taxonomy: RecipeTaxonomy
  onChange?: (taxonomy: RecipeTaxonomy) => void
}

interface TaxonomyPillProps {
  entry: TaxonomyEntry
  onRemove?: (group: EditableGroup, slug: string) => void
}

interface TaxonomyEditorProps {
  taxonomy: RecipeTaxonomy
  onToggle: (group: EditableGroup, slug: string) => void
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
    <span className="inline-flex items-center gap-0.5 text-xs font-medium px-2 py-0.5 rounded-full bg-secondary-100 border border-secondary-400 text-secondary-700">
      {label}
      {onRemove && (
        <button
          type="button"
          onClick={handleRemove}
          className="ml-0.5 leading-none text-secondary-400 hover:text-secondary-700 transition-colors"
          aria-label={t('tags.removeTag', { name: label })}
        >
          ×
        </button>
      )}
    </span>
  )
}

const TaxonomyEditor = ({ taxonomy, onToggle }: TaxonomyEditorProps) => {
  const { t } = useTranslation()

  return (
    <PopupSurface className="absolute left-0 top-6 z-50 w-72 max-h-80 overflow-y-auto bg-white rounded-xl shadow-xl border border-zinc-200 p-3">
      {EDITABLE_GROUPS.map((group) => {
        const selected = taxonomySlugsFor(taxonomy, group)

        return (
          <div key={group} className="mb-3 last:mb-0">
            <p className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              {groupLabel(t, group)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {GROUP_SLUGS[group].map((slug) => {
                const isSelected = selected.includes(slug)
                const stateClass = isSelected
                  ? 'bg-ink text-white border-ink'
                  : 'bg-white text-ink-soft border-line hover:border-line-strong'

                return (
                  <button
                    key={slug}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onToggle(group, slug)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${stateClass}`}
                  >
                    {taxonomyLabel(t, group, slug)}
                  </button>
                )
              })}
            </div>
            {group === 'diet' && (
              <p className="pt-1 text-[11px] text-zinc-400">
                {t('taxonomy.allergyHint')}
              </p>
            )}
          </div>
        )
      })}
    </PopupSurface>
  )
}

const TaxonomyRow = ({ taxonomy, onChange }: TaxonomyRowProps) => {
  const { t } = useTranslation()
  const [editorOpen, setEditorOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const entries = taxonomyEntries(taxonomy)

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setEditorOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)

    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  const handleToggle = useCallback(
    (group: EditableGroup, slug: string) =>
      onChange?.(toggleTaxonomySlug(taxonomy, group, slug)),
    [onChange, taxonomy]
  )
  const toggleEditor = useCallback(() => setEditorOpen((open) => !open), [])

  return (
    <div className="flex flex-wrap gap-1.5 items-center" ref={containerRef}>
      {entries.length === 0 && (
        <span className="text-xs text-zinc-400 italic">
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
        <div className="relative">
          <button
            type="button"
            onClick={toggleEditor}
            aria-expanded={editorOpen}
            className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-zinc-200 hover:bg-zinc-300 text-zinc-600 text-xs font-bold transition-colors"
            aria-label={t('taxonomy.editTags')}
          >
            +
          </button>

          <AnimatePresence>
            {editorOpen && (
              <TaxonomyEditor taxonomy={taxonomy} onToggle={handleToggle} />
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

export default TaxonomyRow
