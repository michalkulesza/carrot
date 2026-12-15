import { useTranslation } from 'react-i18next'

interface ProgressCardProps {
  done: number
  total: number
  isClearing: boolean
  onClearDone: () => void
}

const ProgressCard = ({
  done,
  total,
  isClearing,
  onClearDone,
}: ProgressCardProps) => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface-raised px-5 py-4 shadow-grid-card">
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[17px] font-extrabold text-ink">
          {t('shoppingList.progressInCart', { done, total })}
        </span>
        <button
          type="button"
          onClick={onClearDone}
          disabled={done === 0 || isClearing}
          className="cursor-pointer rounded-lg px-2 py-1 text-[13px] font-bold text-action-ink transition-colors hover:bg-action-tint focus-visible:outline-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent motion-reduce:transition-none"
        >
          {t('shoppingList.clearDone')}
        </button>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={t('shoppingList.progressInCart', { done, total })}
        className="h-1.5 overflow-hidden rounded-full bg-control"
      >
        <div
          className="h-full rounded-full bg-action transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: total ? `${(done / total) * 100}%` : '0%' }}
        />
      </div>
    </section>
  )
}

export default ProgressCard
