import { useTranslation } from 'react-i18next'

/** Decorative twin of the desktop `AddBar`: the field with its hint and the disabled "Add" button. */
const AddBarSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="flex h-12.5 items-center gap-2.5 rounded-2xl bg-surface-raised pl-4 pr-1.5 ring-1 ring-inset ring-input-border">
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        className="shrink-0 text-action"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
      <p className="min-w-0 flex-1 truncate text-sm text-ink-tertiary">
        {t('shoppingList.addBarHint')}
      </p>
      <span className="flex h-10 items-center rounded-xl bg-control px-5 text-sm font-extrabold text-ink-tertiary">
        {t('common.add')}
      </span>
    </div>
  )
}

export default AddBarSkeleton
