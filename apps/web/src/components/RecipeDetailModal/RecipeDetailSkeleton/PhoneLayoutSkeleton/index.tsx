import { useTranslation } from 'react-i18next'
import Skeleton from '../../../Skeleton'
import InfoPanelSkeleton from '../InfoPanelSkeleton'
import NotesFieldSkeleton from '../NotesFieldSkeleton'
import StepCardsSkeleton from '../StepCardsSkeleton'

const PhoneLayoutSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-surface-raised text-ink lg:hidden">
      <div className="flex-1 overflow-hidden pb-30">
        <div className="relative h-85">
          <Skeleton className="h-full w-full" />
          <span className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] h-11 w-11 rounded-full bg-surface-raised/[0.94]" />
        </div>
        <div className="relative -mt-6 flex flex-col gap-4.5 rounded-t-3xl bg-surface-raised px-5 pt-5.5">
          <InfoPanelSkeleton desktop={false} />
          <StepCardsSkeleton desktop={false} />
          <NotesFieldSkeleton desktop={false} />
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex gap-2.5 bg-gradient-to-b from-surface-raised/0 to-surface-raised to-[22%] px-4 pb-7.5 pt-3">
        <p className="flex h-(--size-control) flex-1 items-center justify-center gap-2 rounded-control border border-line bg-surface-raised text-body font-extrabold shadow-button">
          {t('recipes.sectionIngredients')}
        </p>
        <p className="flex h-(--size-control) flex-1 items-center justify-center gap-2 rounded-control bg-action text-body font-extrabold text-action-foreground opacity-50 shadow-button">
          {t('cookMode.start')}
        </p>
      </div>
    </div>
  )
}

export default PhoneLayoutSkeleton
