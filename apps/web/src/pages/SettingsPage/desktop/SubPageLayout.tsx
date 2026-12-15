import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'

interface SubPageLayoutProps {
  title: string
  children: ReactNode
}

/** Settings sub-page frame: "‹ Settings" back link and the page title above a single column. */
const SubPageLayout = ({ title, children }: SubPageLayoutProps) => {
  const { t } = useTranslation()

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-5 px-7 pb-12 pt-6 text-ink">
      <div className="flex flex-col gap-1.5">
        <Link
          to="/settings"
          className="-ml-1.5 inline-flex w-fit cursor-pointer items-center gap-0.5 rounded-lg px-1.5 py-1 text-[13.5px] font-bold text-action-ink transition-colors hover:bg-action-tint focus-visible:outline-2 focus-visible:outline-action motion-reduce:transition-none"
        >
          <span className="rotate-180">
            <ContextMenuIcon path="M9 18l6-6-6-6" size={16} />
          </span>
          {t('settings.title')}
        </Link>
        <h1 className="text-[28px] font-extrabold tracking-[-0.03em]">
          {title}
        </h1>
      </div>
      {children}
    </div>
  )
}

export default SubPageLayout
