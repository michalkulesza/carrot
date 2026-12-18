import { useCallback, useState } from 'react'
import { ChevronDown } from 'react-feather'
import { useTranslation } from 'react-i18next'
import HouseholdSwitcher from './HouseholdSwitcher'
import SkeletonText from './Skeleton/SkeletonText'
import { FOCUS_RING } from '../utils/focusRing'
import { useHousehold } from '../context/useHousehold'
import { householdNameColors } from '../utils/readableColor'

interface PageHeaderProps {
  title: string
  action?: React.ReactNode
  searchSlot?: React.ReactNode
}

const PageHeader = ({ title, action, searchSlot }: PageHeaderProps) => {
  const { t } = useTranslation()
  const { activeHousehold, isLoadingHouseholds } = useHousehold()
  const [switcherOpen, setSwitcherOpen] = useState(false)

  const bandColor = activeHousehold?.color ?? null
  const householdName = activeHousehold
    ? activeHousehold.name
    : t('nav.personalLibrary')

  const headerClassName =
    'sticky top-0 z-sticky border-b border-line bg-background pt-[env(safe-area-inset-top)] md:rounded-t-xl'
  // The household tint is layered over the opaque bg-background so content never shows through.
  const headerStyle = bandColor
    ? {
        backgroundImage: `linear-gradient(${bandColor}18, ${bandColor}18)`,
        borderBottomColor: `${bandColor}40`,
      }
    : undefined

  // The household's own colour as text, adjusted per theme so it reads on the tinted header.
  const nameColors = bandColor ? householdNameColors(bandColor) : null
  const nameStyle = nameColors
    ? ({
        '--household-name-light':
          nameColors.light ?? 'var(--color-ink-secondary)',
        '--household-name-dark':
          nameColors.dark ?? 'var(--color-ink-secondary)',
      } as React.CSSProperties)
    : undefined

  const handleOpenSwitcher = useCallback(() => setSwitcherOpen(true), [])
  const handleCloseSwitcher = useCallback(() => setSwitcherOpen(false), [])

  return (
    <header className={headerClassName} style={headerStyle}>
      <div className="flex items-center justify-between px-4 md:px-6 h-14 max-w-lg mx-auto md:max-w-none md:mx-0">
        {/* The h1 is a sibling of the button (a button's children are presentational, which
            would erase the heading). The button's ::after stretches over the title so the
            whole block still opens the switcher on tap. */}
        <div className="relative flex-1 min-w-0 text-left md:hidden">
          <h1 className="text-title font-bold leading-tight truncate">
            {title}
          </h1>
          {isLoadingHouseholds ? (
            <SkeletonText className="text-label leading-tight" width="w-24" />
          ) : (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`${t('households.switchContext')}: ${householdName}`}
              className={`${bandColor ? 'text-(--household-name-light) dark:text-(--household-name-dark)' : ''} flex max-w-full cursor-pointer items-center gap-0.5 rounded-sm text-label font-semibold uppercase tracking-wide leading-tight after:absolute after:inset-0 after:content-[''] ${FOCUS_RING}`}
              style={nameStyle}
              onClick={handleOpenSwitcher}
            >
              <span className="truncate">{householdName}</span>
              <ChevronDown
                aria-hidden="true"
                size={12}
                strokeWidth={2.5}
                className="shrink-0 opacity-60"
              />
            </button>
          )}
        </div>
        <h1 className="hidden md:block text-title font-bold leading-tight truncate shrink-0">
          {title}
        </h1>
        {searchSlot && (
          <div className="hidden md:flex flex-1 mx-4 max-w-120">
            {searchSlot}
          </div>
        )}
        <div
          className={`flex items-center gap-1 shrink-0 ${searchSlot ? '' : 'md:ml-auto'} ml-2`}
        >
          {action}
        </div>
      </div>
      {/* HouseholdSwitcher lives in the Sidebar on desktop; kept here for mobile's tap-to-switch header */}
      <HouseholdSwitcher isOpen={switcherOpen} onClose={handleCloseSwitcher} />
    </header>
  )
}

export default PageHeader
