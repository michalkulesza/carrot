import { Sliders } from 'react-feather'
import { useTranslation } from 'react-i18next'

interface SortFilterButtonProps {
  open: boolean
  badgeCount: number
  onToggle: () => void
}

const SortFilterButton = ({
  open,
  badgeCount,
  onToggle,
}: SortFilterButtonProps) => {
  const { t } = useTranslation()

  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={`flex h-7 items-center gap-1.5 rounded-[9px] px-2.5 text-[12.5px] font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${
        open
          ? 'bg-fill-strong text-fill-strong-ink'
          : 'bg-control text-ink-body hover:bg-control-hover'
      }`}
    >
      <Sliders size={13} aria-hidden="true" />
      {t('recipes.sortFilter')}
      {badgeCount > 0 && (
        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-[10.5px] font-bold text-action-foreground">
          {badgeCount}
        </span>
      )}
    </button>
  )
}

export default SortFilterButton
