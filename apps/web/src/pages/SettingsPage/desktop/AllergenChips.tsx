import { useTranslation } from 'react-i18next'
import Skeleton from '../../../components/Skeleton'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import { normalizeAllergenKey } from '../helpers'

interface AllergenChipsProps {
  keys: string[]
  namespace: 'allergens' | 'intolerances'
  selected: string[]
  onToggle: (key: string) => void
  /** The saved list is unknown: show chip-shaped placeholders (same labels, so same widths) that cannot be pressed. */
  isLoading?: boolean
  /** Names the group of chips (the section heading). */
  groupLabel: string
}

/** Toggle chips; a chip is pressed when the allergen or intolerance is avoided. */
const AllergenChips = ({
  keys,
  namespace,
  selected,
  onToggle,
  isLoading = false,
  groupLabel,
}: AllergenChipsProps) => {
  const { t } = useTranslation()

  if (isLoading)
    return (
      <div aria-hidden="true" className="flex flex-wrap gap-2">
        {keys.map((key) => (
          <span
            key={key}
            className="relative inline-flex h-9 items-center rounded-full border border-transparent px-3.5 text-meta font-bold text-transparent"
          >
            <Skeleton className="absolute inset-0 rounded-full" />
            {t(`${namespace}.${normalizeAllergenKey(key)}`)}
          </span>
        ))}
      </div>
    )

  return (
    <div role="group" aria-label={groupLabel} className="flex flex-wrap gap-2">
      {keys.map((key) => {
        const pressed = selected.includes(key)

        return (
          <button
            key={key}
            type="button"
            aria-pressed={pressed}
            onClick={() => onToggle(key)}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-meta font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action motion-reduce:transition-none ${
              pressed
                ? 'border-transparent bg-allergen text-allergen-ink hover:brightness-95'
                : 'border-line bg-surface-raised text-ink-secondary hover:bg-control hover:text-ink'
            }`}
          >
            {pressed && <ContextMenuIcon path="M5 12l5 5 9-10" size={14} />}
            {t(`${namespace}.${normalizeAllergenKey(key)}`)}
          </button>
        )
      })}
    </div>
  )
}

export default AllergenChips
