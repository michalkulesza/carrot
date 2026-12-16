import { useTranslation } from 'react-i18next'

const HouseholdButtonSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className="flex h-11 w-full items-center gap-2.5 rounded-2xl bg-sidebar-card p-1.25"
    >
      <span className="h-8.5 w-8.5 shrink-0 animate-pulse motion-reduce:animate-none rounded-field bg-overlay-hover" />
    </div>
  )
}

export default HouseholdButtonSkeleton
