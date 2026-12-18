import { useTranslation } from 'react-i18next'
import Skeleton from '../../../../Skeleton'
import SkeletonText from '../../../../Skeleton/SkeletonText'
import SpecRowSkeleton from './SpecRowSkeleton'

const SpecSheetSkeleton = ({ desktop }: { desktop: boolean }) => {
  const { t } = useTranslation()
  const labelClass = `font-semibold text-ink-secondary ${desktop ? 'text-sm' : 'text-body'}`

  return (
    <div className="flex flex-col border-t border-line">
      <SpecRowSkeleton
        label={t('recipes.totalTime')}
        desktop={desktop}
        valueClass="h-4 w-20"
      />
      <SpecRowSkeleton
        label={t('recipes.calories')}
        desktop={desktop}
        valueClass="h-4 w-16"
      />
      <div
        className={`flex flex-col gap-2 border-b border-line ${
          desktop ? 'pb-3 pt-2.5' : 'pb-3.5 pt-3'
        }`}
      >
        <div className="flex justify-between">
          <span className={labelClass}>{t('recipes.macros')}</span>
          <span className="text-meta font-semibold text-ink-tertiary">
            {t('recipes.perServing')}
          </span>
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
        <SkeletonText className="text-meta font-bold" width="w-full" />
      </div>
      <SpecRowSkeleton
        label={t('recipes.serves')}
        desktop={desktop}
        valueClass={desktop ? 'h-7.5 w-24' : 'h-11 w-32'}
      />
      {'wakeLock' in navigator && (
        <div
          className={`flex items-center justify-between border-b border-line ${
            desktop ? 'py-2.5' : 'min-h-15 gap-3'
          }`}
        >
          <div className="flex flex-col">
            <span
              className={
                desktop
                  ? 'text-sm font-semibold text-ink-secondary'
                  : 'text-body font-bold text-ink'
              }
            >
              {t('settings.screenAwake')}
            </span>
            <span
              className={`text-ink-tertiary ${desktop ? 'text-xs' : 'text-meta'}`}
            >
              {t('recipes.screenAwakeHint')}
            </span>
          </div>
          <Skeleton
            className={`shrink-0 rounded-full ${desktop ? 'h-5.5 w-10' : 'h-7 w-12'}`}
          />
        </div>
      )}
    </div>
  )
}

export default SpecSheetSkeleton
