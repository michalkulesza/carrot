import { Sliders } from 'react-feather'
import { useTranslation } from 'react-i18next'

interface SortFilterButtonProps {
  badgeCount: number
  onClick: () => void
}

const SortFilterButton = ({ badgeCount, onClick }: SortFilterButtonProps) => {
  const { t } = useTranslation()

  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      data-sort-filter-trigger=""
      className="flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[13px] bg-control px-4 text-[14px] font-semibold text-ink cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      <Sliders size={16} aria-hidden={true} />
      {t('recipes.sortFilter')}
      {badgeCount > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-action px-1.5 text-xs font-bold text-action-foreground">
          {badgeCount}
        </span>
      )}
    </button>
  )
}

export default SortFilterButton
