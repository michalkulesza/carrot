import { useTranslation } from 'react-i18next'
import { HelpCircle, Settings } from 'react-feather'
import Skeleton from '../../Skeleton'
import SkeletonText from '../../Skeleton/SkeletonText'
import HouseholdButtonSkeleton from '../../Sidebar/HouseholdButtonSkeleton'
import NextMealCardSkeleton from '../../NextMealCardSkeleton'
import { NAV_ITEMS } from '../../navItems'

const ITEM_CLASS =
  'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-body'
const IDLE_CLASS = 'font-medium text-sidebar-ink'
const ACTIVE_CLASS =
  'bg-fill-strong font-semibold text-fill-strong-ink shadow-sidebar-active'
/** Sections that show a count next to their label. */
const COUNTED_KEYS = ['recipes', 'shopping']

interface SidebarSkeletonProps {
  pathname: string
}

/** Inert copy of Sidebar's frame with real nav labels and placeholders for household, counts and user. */
const SidebarSkeleton = ({ pathname }: SidebarSkeletonProps) => {
  const { t } = useTranslation()
  const section = pathname.split('/')[1] ?? ''

  return (
    <div className="sticky top-0 z-sidebar hidden h-screen w-64 shrink-0 flex-col gap-4 overflow-hidden border-r border-overlay-hover bg-gradient-to-b from-sidebar-from to-sidebar-to px-3.5 py-5 md:flex">
      <span className="flex items-center gap-2.5 px-1">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-badge bg-gradient-to-br from-action-hover to-action">
          <img src="/favicon.svg" alt="" className="h-full w-full" />
        </span>
        <span className="text-title font-extrabold tracking-tight text-sidebar-ink">
          carrot
        </span>
      </span>
      <HouseholdButtonSkeleton folded={false} />
      <div className="flex flex-col gap-0.5">
        {NAV_ITEMS.map(({ key, to, Icon, labelKey }) => (
          <span
            key={key}
            className={`${ITEM_CLASS} ${to === `/${section}` ? ACTIVE_CLASS : IDLE_CLASS}`}
          >
            <Icon
              size={19}
              className={
                to === `/${section}`
                  ? 'text-fill-strong-icon'
                  : 'text-sidebar-icon'
              }
            />
            <span>{t(labelKey)}</span>
            {COUNTED_KEYS.includes(key) && (
              <Skeleton tone="sidebar" className="ml-auto h-3 w-5 rounded" />
            )}
          </span>
        ))}
      </div>
      <div className="mt-auto flex flex-col gap-4">
        {section !== '' && <NextMealCardSkeleton />}
        <span className="flex h-9 w-full items-center gap-3 px-3 text-sm font-medium text-sidebar-ink">
          <HelpCircle size={18} className="shrink-0 text-sidebar-icon" />
          <span>{t('nav.helpFeedback')}</span>
        </span>
        <span className="flex items-center gap-2.5 px-1">
          <Skeleton tone="sidebar" className="h-8 w-8 shrink-0 rounded-full" />
          <SkeletonText
            tone="sidebar"
            width="w-24"
            className="min-w-0 flex-1 text-meta font-semibold"
          />
          <span className="flex h-7.5 w-7.5 shrink-0 items-center justify-center text-sidebar-icon">
            <Settings size={17} />
          </span>
        </span>
      </div>
    </div>
  )
}

export default SidebarSkeleton
