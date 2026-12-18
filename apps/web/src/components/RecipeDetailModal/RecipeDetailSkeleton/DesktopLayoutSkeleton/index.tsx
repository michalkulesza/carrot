import { useTranslation } from 'react-i18next'
import Skeleton from '../../../Skeleton'
import IngredientsCardSkeleton from '../IngredientsCardSkeleton'
import InfoPanelSkeleton from '../InfoPanelSkeleton'
import NotesFieldSkeleton from '../NotesFieldSkeleton'
import StepCardsSkeleton from '../StepCardsSkeleton'

const DesktopLayoutSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="hidden h-full min-h-0 grid-cols-[var(--container-narrow)_minmax(0,1fr)] bg-surface-raised text-ink lg:grid">
      <aside className="flex min-h-0 flex-col overflow-hidden border-r border-line bg-surface-raised">
        <Skeleton className="mx-3 mt-3 h-50 shrink-0 rounded-control" />
        <div className="flex flex-col gap-4.5 px-5.5 pb-6 pt-4.5">
          <InfoPanelSkeleton desktop />
          <NotesFieldSkeleton desktop />
        </div>
      </aside>
      <div className="flex min-h-0 flex-col">
        <header className="flex h-21.25 shrink-0 items-center gap-4 border-b border-line px-7">
          <p className="flex-1 text-subtitle font-extrabold">
            {t('recipes.recipeHeading')}
          </p>
          <Skeleton className="h-11.25 w-36 rounded-xl" />
          <span className="h-10 w-10 shrink-0" />
        </header>
        <div className="flex flex-1 flex-col gap-3 overflow-hidden px-7 py-5">
          <IngredientsCardSkeleton />
          <StepCardsSkeleton desktop />
        </div>
      </div>
    </div>
  )
}

export default DesktopLayoutSkeleton
