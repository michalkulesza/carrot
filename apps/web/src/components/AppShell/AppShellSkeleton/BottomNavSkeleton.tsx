import { Fragment } from 'react'
import { Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { NAV_ITEMS } from '../../navItems'

const ITEM_CLASS = 'flex flex-1 flex-col items-center gap-0.5 pt-3 pb-2 text-xs'
const ADD_AFTER_INDEX = 2

/** Inert copy of BottomNav's frame, icons and labels (known text); nothing in it is focusable. */
const BottomNavSkeleton = ({ pathname }: { pathname: string }) => {
  const { t } = useTranslation()
  const section = pathname.split('/')[1] ?? ''

  return (
    <div className="fixed inset-x-0 bottom-0 z-nav border-t border-line bg-surface-raised pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto flex h-[calc(var(--bottom-nav-height)-1px)] max-w-lg items-end">
        {NAV_ITEMS.map(({ key, to, Icon, labelKey }, index) => {
          const isActive = to === `/${section}`
          const tone = isActive
            ? 'font-medium text-action-ink'
            : 'text-ink-tertiary'

          return (
            <Fragment key={key}>
              <span className={`${ITEM_CLASS} ${tone}`}>
                <Icon size={22} />
                <span>{t(labelKey)}</span>
              </span>
              {index === ADD_AFTER_INDEX && (
                <span className="-mt-6 flex flex-1 flex-col items-center pb-2">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-action text-action-foreground shadow-lg">
                    <Plus size={20} strokeWidth={2.5} />
                  </span>
                  <span className="mt-1 text-xs text-ink-tertiary">
                    {t('nav.addRecipe')}
                  </span>
                </span>
              )}
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

export default BottomNavSkeleton
