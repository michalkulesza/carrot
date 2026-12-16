import { useTranslation } from 'react-i18next'

const HouseholdButtonSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className="flex h-11 w-full items-center gap-2.5 rounded-2xl bg-sidebar-card p-[5px]"
    >
      <span className="h-[34px] w-[34px] shrink-0 animate-pulse motion-reduce:animate-none rounded-[10px] bg-sidebar-hover" />
    </div>
  )
}

export default HouseholdButtonSkeleton
