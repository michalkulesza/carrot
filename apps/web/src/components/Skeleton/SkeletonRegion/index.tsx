import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface SkeletonRegionProps {
  /** Layout classes; the placeholders behave as direct children of this element. */
  className?: string
  children: ReactNode
}

/** A loading area: announces "Loading" once and hides its placeholders from assistive tech. */
const SkeletonRegion = ({ className, children }: SkeletonRegionProps) => {
  const { t } = useTranslation()

  return (
    <div role="status" className={className}>
      <span className="sr-only">{t('common.loading')}</span>
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </div>
  )
}

export default SkeletonRegion
