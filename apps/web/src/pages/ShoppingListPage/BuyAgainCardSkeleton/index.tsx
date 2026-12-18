import { useTranslation } from 'react-i18next'
import Skeleton from '../../../components/Skeleton'

const CHIP_WIDTHS = ['w-16', 'w-22', 'w-18', 'w-20']

/** Decorative twin of `BuyAgainCard`: the real title and hint, chips still to arrive. */
const BuyAgainCardSkeleton = () => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-2.5 rounded-card border border-line bg-surface-raised p-4 shadow-grid-card">
      <p className="text-body font-bold">{t('shoppingList.buyAgain.title')}</p>
      <p className="-mt-1.5 text-xs text-ink-secondary">
        {t('shoppingList.buyAgain.hintWeb')}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {CHIP_WIDTHS.map((width, index) => (
          <Skeleton key={index} className={`h-7.5 rounded-full ${width}`} />
        ))}
      </div>
    </section>
  )
}

export default BuyAgainCardSkeleton
