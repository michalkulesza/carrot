import { useTranslation } from 'react-i18next'

const DesktopEmptyState = () => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col items-center gap-3 rounded-card border border-line bg-surface-raised px-8 py-14 text-center shadow-grid-card">
      <span
        aria-hidden="true"
        className="flex h-16 w-16 items-center justify-center rounded-full bg-action-tint text-action-ink"
      >
        <svg
          width="30"
          height="30"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0" />
        </svg>
      </span>
      <h2 className="text-title font-extrabold text-ink">
        {t('shoppingList.emptyTitle')}
      </h2>
      <p className="max-w-narrow text-sm text-ink-secondary">
        {t('shoppingList.emptyBody')}
      </p>
    </section>
  )
}

export default DesktopEmptyState
