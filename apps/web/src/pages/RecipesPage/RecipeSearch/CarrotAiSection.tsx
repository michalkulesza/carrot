import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import CarrotAiLoading from './CarrotAiLoading'
import SparkleIcon from './SparkleIcon'
import { SECTION_HEADER_CLASS } from './helpers'

interface CarrotAiSectionProps {
  isLoading: boolean
  recipeCount: number
  children: ReactNode
}

const CarrotAiSection = ({
  isLoading,
  recipeCount,
  children,
}: CarrotAiSectionProps) => {
  const { t } = useTranslation()

  return (
    <div role="group" aria-label={t('search.carrotAi')}>
      <div className={SECTION_HEADER_CLASS} aria-hidden="true">
        <span className="flex items-center gap-1.5 text-action-ink">
          <SparkleIcon className="w-[13px] h-[13px] text-action" />
          {t('search.carrotAi')}
        </span>
        <span className="flex-1" />
        <span className="font-semibold tracking-normal normal-case">
          {t('search.ideasThatFit')}
        </span>
      </div>
      {isLoading ? <CarrotAiLoading recipeCount={recipeCount} /> : children}
    </div>
  )
}

export default CarrotAiSection
