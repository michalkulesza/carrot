import { useTranslation } from 'react-i18next'
import Skeleton from '../../../Skeleton'
import SkeletonText from '../../../Skeleton/SkeletonText'

const STEP_ROWS = 3

const StepCardsSkeleton = ({ desktop }: { desktop: boolean }) => {
  const { t } = useTranslation()

  return (
    <section className={`flex flex-col ${desktop ? 'gap-3' : 'gap-2.5'}`}>
      <div
        className={`flex flex-col gap-2 ${desktop ? 'px-0.5 pb-1 pt-3' : 'pt-1.5'}`}
      >
        <div className="flex items-baseline gap-2">
          <p
            className={`font-extrabold ${desktop ? 'text-subtitle' : 'text-title'}`}
          >
            {t('recipes.method')}
          </p>
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
      </div>
      <ol className={`flex flex-col ${desktop ? 'gap-3' : 'gap-2.5'}`}>
        {Array.from({ length: STEP_ROWS }, (_, index) => (
          <li
            key={index}
            className={`flex rounded-control border border-line bg-surface-raised ${
              desktop ? 'gap-4 px-4.5 py-4' : 'gap-3 p-3.5'
            }`}
          >
            <Skeleton
              className={`shrink-0 self-start rounded-full ${desktop ? 'h-7.5 w-7.5' : 'h-7 w-7'}`}
            />
            <div className="flex flex-1 flex-col">
              <SkeletonText
                className={`text-body ${desktop ? 'leading-[1.55]' : 'leading-[1.5]'}`}
              />
              <SkeletonText
                className={`text-body ${desktop ? 'leading-[1.55]' : 'leading-[1.5]'}`}
                width="w-4/5"
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default StepCardsSkeleton
