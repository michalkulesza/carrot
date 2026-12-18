import { useTranslation } from 'react-i18next'
import PageHeaderSkeleton from '../../../../components/PageHeaderSkeleton'
import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import MyRecipeRowSkeleton from '../../MyRecipeRowSkeleton'
import PhoneSectionSkeleton from '../PhoneSectionSkeleton'
import StatsSection from '../../StatsSection'

const SECTION_HEADING_CLASS =
  'text-xs font-semibold uppercase tracking-wide text-ink-tertiary'

/** Phone settings (one long page) while the data loads: header, profile, stats, households and my recipes. */
const PhoneSettingsSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <PageHeaderSkeleton title={t('settings.title')} />
      <div className="px-4 md:px-6 py-6 flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <Skeleton className="w-12 h-12 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <SkeletonText className="text-body font-semibold" width="w-28" />
            <SkeletonText className="text-sm" width="w-44" />
          </div>
        </div>
        <StatsSection stats={null} isLoading />
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className={SECTION_HEADING_CLASS}>{t('settings.households')}</p>
            <span className="inline-flex h-8 items-center rounded-lg bg-control px-3 text-sm font-medium text-ink">
              {t('settings.newHousehold')}
            </span>
          </div>
          <div className="rounded-xl border border-line bg-surface-raised p-3 flex items-center gap-3">
            <Skeleton className="w-4 h-4 rounded-full shrink-0" />
            <div className="flex-1 min-w-0">
              <SkeletonText className="text-sm font-medium" width="w-32" />
              <SkeletonText className="text-xs" width="w-16" />
            </div>
            <Skeleton className="h-8 w-20 shrink-0 rounded-lg" />
          </div>
        </section>
        <section className="flex flex-col gap-3">
          <p className={SECTION_HEADING_CLASS}>{t('settings.myRecipes')}</p>
          <div className="flex flex-col gap-2">
            <MyRecipeRowSkeleton />
            <MyRecipeRowSkeleton />
          </div>
        </section>
        <PhoneSectionSkeleton
          label={t('settings.allergiesIntolerances')}
          rows={3}
        />
        <PhoneSectionSkeleton label={t('settings.account')} rows={2} />
        <PhoneSectionSkeleton label={t('settings.preferences')} rows={3} />
        <PhoneSectionSkeleton label={t('settings.privacy')} rows={1} />
        <PhoneSectionSkeleton label={t('settings.timers')} rows={2} />
        <PhoneSectionSkeleton label={t('settings.data')} rows={2} />
      </div>
    </>
  )
}

export default PhoneSettingsSkeleton
