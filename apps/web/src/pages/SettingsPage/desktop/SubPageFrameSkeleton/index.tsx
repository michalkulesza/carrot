import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import ContextMenuIcon from '../../../../components/ContextMenu/ContextMenuIcon'

interface SubPageFrameSkeletonProps {
  title: string
  children: ReactNode
}

/** Decorative twin of `SubPageLayout`: the back label and the title are text, not a link and a heading. */
const SubPageFrameSkeleton = ({
  title,
  children,
}: SubPageFrameSkeletonProps) => {
  const { t } = useTranslation()

  return (
    <div className="mx-auto flex max-w-settings flex-col gap-5 px-7 pb-12 pt-6 text-ink">
      <div className="flex flex-col gap-1.5">
        <span className="-ml-1.5 inline-flex w-fit items-center gap-0.5 px-1.5 py-1 text-meta font-bold text-action-ink">
          <span className="rotate-180">
            <ContextMenuIcon path="M9 18l6-6-6-6" size={16} />
          </span>
          {t('settings.title')}
        </span>
        <p className="text-display font-extrabold tracking-display">{title}</p>
      </div>
      {children}
    </div>
  )
}

export default SubPageFrameSkeleton
