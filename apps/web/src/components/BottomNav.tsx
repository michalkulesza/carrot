import { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Book,
  Calendar,
  Home,
  ShoppingCart,
  Settings,
  Plus,
} from 'react-feather'
import { useHousehold } from '../context/useHousehold'
import InvitationCountBadge from './InvitationCountBadge'

interface BottomNavProps {
  onAddRecipe: () => void
}

const active =
  'text-action-ink flex flex-col items-center gap-0.5 flex-1 pt-3 pb-2 text-xs font-medium'
const idle =
  'text-ink-tertiary flex flex-col items-center gap-0.5 flex-1 pt-3 pb-2 text-xs'

const getNavLinkClassName = ({ isActive }: { isActive: boolean }) =>
  isActive ? active : idle

interface NavItemProps {
  to: string
  end?: boolean
  icon: ReactNode
  label: string
  badgeCount?: number
  ariaLabel?: string
}

const NavItem = ({
  to,
  end,
  icon,
  label,
  badgeCount = 0,
  ariaLabel,
}: NavItemProps) => (
  <NavLink
    to={to}
    end={end}
    className={getNavLinkClassName}
    aria-label={ariaLabel}
  >
    <span aria-hidden="true" className="relative">
      {icon}
      <InvitationCountBadge
        count={badgeCount}
        className="absolute -top-1.5 -right-2.5"
      />
    </span>
    <span>{label}</span>
  </NavLink>
)

interface AddRecipeButtonProps {
  onAddRecipe: () => void
  label: string
}

const AddRecipeButton = ({ onAddRecipe, label }: AddRecipeButtonProps) => (
  <div className="flex flex-col items-center flex-1 -mt-6 pb-2">
    <button
      onClick={onAddRecipe}
      className="w-14 h-14 rounded-full bg-action text-action-foreground shadow-lg flex items-center justify-center text-title active:scale-95 transition-transform"
      aria-label={label}
    >
      <Plus aria-hidden="true" size={20} strokeWidth={2.5} />
    </button>
    <span className="text-xs text-ink-tertiary mt-1">{label}</span>
  </div>
)

const BottomNav = ({ onAddRecipe }: BottomNavProps) => {
  const { t } = useTranslation()
  const { households, isLoadingHouseholds, invitations } = useHousehold()
  const gated = !isLoadingHouseholds && households.length === 0
  const invitationCount = invitations.length
  const settingsAriaLabel =
    invitationCount > 0
      ? `${t('nav.settings')}, ${t('invitations.sectionTitle')}: ${invitationCount}`
      : undefined

  return (
    <nav
      aria-label={t('nav.mainNavigation')}
      className="md:hidden fixed bottom-0 inset-x-0 z-nav bg-surface-raised border-t border-line pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex h-[calc(var(--bottom-nav-height)-1px)] items-end max-w-lg mx-auto">
        {!gated && (
          <>
            <NavItem
              to="/"
              end
              icon={<Home size={22} />}
              label={t('nav.home')}
            />
            <NavItem
              to="/recipes"
              icon={<Book size={22} />}
              label={t('nav.recipes')}
            />
            <NavItem
              to="/plan"
              icon={<Calendar size={22} />}
              label={t('nav.mealPlan')}
            />
            <AddRecipeButton
              onAddRecipe={onAddRecipe}
              label={t('nav.addRecipe')}
            />
            <NavItem
              to="/shopping"
              icon={<ShoppingCart size={22} />}
              label={t('nav.shopping')}
            />
          </>
        )}
        <NavItem
          to="/settings"
          icon={<Settings size={22} />}
          label={t('nav.settings')}
          badgeCount={invitationCount}
          ariaLabel={settingsAriaLabel}
        />
      </div>
    </nav>
  )
}

export default BottomNav
