import { Star } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../../../utils/focusRing'

interface FavouritesChipProps {
  active: boolean
  onToggle: () => void
}

const FavouritesChip = ({ active, onToggle }: FavouritesChipProps) => {
  const { t } = useTranslation()
  const label = t('recipes.filterFavourites')
  const stateClass = active
    ? 'border-action text-action-ink'
    : 'border-line text-ink-body hover:border-line-strong'

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-pressed={active}
      className={`shrink-0 flex cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border bg-surface-raised px-2 py-1.5 text-sm font-bold transition-colors motion-reduce:transition-none md:px-3 md:py-2 ${FOCUS_RING} ${stateClass}`}
    >
      <Star
        size={14}
        fill={active ? 'currentColor' : 'none'}
        aria-hidden={true}
      />
      <span className="hidden md:inline">{label}</span>
    </button>
  )
}

export default FavouritesChip
