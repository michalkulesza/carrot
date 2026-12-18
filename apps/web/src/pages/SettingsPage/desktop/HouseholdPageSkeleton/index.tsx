import { useTranslation } from 'react-i18next'
import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import { PRESET_COLORS } from '../../helpers'
import SettingsCard from '../SettingsCard'
import SettingsRowSkeleton from '../SettingsRowSkeleton'

const MEMBER_ROWS = 2
const SECTION_HEADING_CLASS =
  'px-1 text-label font-extrabold uppercase tracking-caps text-ink-tertiary'
const CARD_CLASS =
  'flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-5 shadow-segment'

/**
 * Body of the household sub-page while the household loads: identity card, members, invite card, name card and
 * the leave row. Decorative; render it inside `SubPageLayout` (the real one or the skeleton frame).
 */
const HouseholdPageSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <div className="flex items-center gap-4 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <Skeleton className="size-14 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <SkeletonText className="text-subtitle font-extrabold" width="w-40" />
          <SkeletonText className="text-meta" width="w-52" />
        </div>
      </div>

      <section className="flex flex-col gap-2.5">
        <h2 className={SECTION_HEADING_CLASS}>{t('settings.members')}</h2>
        <SettingsCard>
          {Array.from({ length: MEMBER_ROWS }, (_, index) => (
            <SettingsRowSkeleton key={index} />
          ))}
        </SettingsCard>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className={SECTION_HEADING_CLASS}>{t('settings.inviteSomeone')}</h2>
        <div className={CARD_CLASS}>
          <p className="text-meta text-ink-secondary">
            {t('settings.inviteSomeoneDesc')}
          </p>
          <Skeleton className="h-9.5 w-44 rounded-field" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-[calc(1lh+2rem)] rounded-2xl text-display font-mono" />
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-8 w-20 rounded-field" />
              <Skeleton className="h-8 w-20 rounded-field" />
            </div>
            <SkeletonText className="text-xs" width="w-2/3" />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className={SECTION_HEADING_CLASS}>
          {t('settingsPage.household.nameAndColour')}
        </h2>
        <div className={CARD_CLASS}>
          <Skeleton className="h-10 rounded-field" />
          <div className="flex flex-wrap gap-2.5">
            {Array.from({ length: PRESET_COLORS.length }, (_, index) => (
              <Skeleton key={index} className="size-8 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-8 w-32 rounded-field" />
        </div>
      </section>

      <SettingsCard>
        <SettingsRowSkeleton withSub={false} />
      </SettingsCard>
    </>
  )
}

export default HouseholdPageSkeleton
