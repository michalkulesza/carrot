import { useTranslation } from 'react-i18next'
import Skeleton from '../../../components/Skeleton'

/** Decorative twin of the phone/tablet `AddItemRow`: the docked bar on phones, the inline row from md up. */
const AddItemRowSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom))] z-sticky flex flex-col gap-2 border-t border-line bg-surface-raised px-3.5 pb-3 pt-3 md:static md:z-auto md:h-13 md:flex-row md:items-center md:gap-2.5 md:rounded-control md:border md:border-[1.5px] md:border-input-border md:py-0 md:pl-4 md:pr-1.5">
      <div className="flex min-h-0 gap-1.5 md:hidden" />
      <div className="flex items-center gap-2 md:contents">
        <div className="flex h-13 flex-1 items-center rounded-full bg-control px-4.5 ring-1 ring-inset ring-input-border md:h-auto md:bg-transparent md:p-0 md:ring-0">
          <p className="min-w-0 flex-1 truncate text-input text-ink-tertiary md:text-sm">
            {t('shoppingList.addItemShort')}
          </p>
        </div>
        <Skeleton className="h-13 w-13 shrink-0 rounded-full md:h-10 md:w-20 md:rounded-field" />
      </div>
    </div>
  )
}

export default AddItemRowSkeleton
