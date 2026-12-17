import { memo, useCallback, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Book,
  Calendar,
  Home,
  Plus,
  Settings,
  ShoppingCart,
} from 'react-feather'
import { useShoppingListCount } from '@carrot/shared/hooks/useShoppingListCount'
import type { RecipeOut } from '@carrot/shared/types'
import NextMealCard from '../NextMealCard'
import NextMealCardSkeleton from '../NextMealCardSkeleton'
import { useHousehold } from '../../context/HouseholdContext'
import { useSidebarFold } from '../../context/SidebarFoldContext'
import ActivityCards from './ActivityCards'
import type { ImportActions } from './ActivityCards/ImportsCard'
import HelpMenu from './HelpMenu'
import HouseholdButtonSkeleton from './HouseholdButtonSkeleton'
import HouseholdCard from './HouseholdCard'
import HouseholdDropdown from './HouseholdDropdown'
import SidebarLink from './SidebarLink'
import SidebarLogo from './SidebarLogo'
import SidebarUserRow from './SidebarUserRow'

interface NavItem {
  key: string
  to?: string
  end?: boolean
  labelKey: string
  Icon: ComponentType<{ size?: number; className?: string }>
}

interface SidebarProps {
  hideNextMeal?: boolean
  hideImports?: boolean
  recipeCount: number
  recipes: RecipeOut[]
  recipesLoading: boolean
  imports: ImportActions
}

const NAV_ITEMS: NavItem[] = [
  { key: 'home', to: '/', end: true, labelKey: 'nav.home', Icon: Home },
  { key: 'recipes', to: '/recipes', labelKey: 'nav.recipes', Icon: Book },
  { key: 'plan', to: '/plan', labelKey: 'nav.mealPlan', Icon: Calendar },
  {
    key: 'shopping',
    to: '/shopping',
    labelKey: 'nav.shopping',
    Icon: ShoppingCart,
  },
  {
    key: 'settings',
    to: '/settings',
    labelKey: 'nav.settings',
    Icon: Settings,
  },
]

const GATED_NAV_ITEMS: NavItem[] = [
  {
    key: 'newHousehold',
    to: '/',
    end: true,
    labelKey: 'nav.newHousehold',
    Icon: Plus,
  },
  {
    key: 'settings',
    to: '/settings',
    labelKey: 'nav.settings',
    Icon: Settings,
  },
]

const Sidebar = ({
  hideNextMeal = false,
  hideImports = false,
  recipeCount,
  recipes,
  recipesLoading,
  imports,
}: SidebarProps) => {
  const { households, isLoadingHouseholds, invitations } = useHousehold()
  const { folded } = useSidebarFold()
  const { t } = useTranslation()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const cardRef = useRef<HTMLButtonElement>(null)
  const isGated = !isLoadingHouseholds && households.length === 0
  const shoppingCount = useShoppingListCount(!isGated)
  const navItems = isGated ? GATED_NAV_ITEMS : NAV_ITEMS
  const widthClass = folded ? 'w-18' : 'w-64'

  const toggleDropdown = useCallback(() => setDropdownOpen((open) => !open), [])
  const closeDropdown = useCallback(() => setDropdownOpen(false), [])

  const getCount = (key: string) => {
    if (isGated) return { count: null, loading: false }
    if (key === 'recipes') {
      return {
        count: recipesLoading ? null : recipeCount,
        loading: recipesLoading,
      }
    }
    if (key === 'shopping') {
      return { count: shoppingCount, loading: shoppingCount === null }
    }

    return { count: null, loading: false }
  }

  return (
    <aside
      aria-label={t('nav.sidebar')}
      className={`sticky top-0 z-sidebar hidden h-screen shrink-0 flex-col gap-4 overflow-hidden border-r border-overlay-hover bg-gradient-to-b from-sidebar-from to-sidebar-to px-3.5 py-5 transition-[width] duration-500 ease-[cubic-bezier(.22,.8,.2,1)] motion-reduce:transition-none md:flex ${widthClass}`}
    >
      <SidebarLogo folded={folded} />

      {isLoadingHouseholds && <HouseholdButtonSkeleton />}
      {!isLoadingHouseholds && !isGated && (
        <HouseholdCard
          folded={folded}
          expanded={dropdownOpen}
          buttonRef={cardRef}
          onOpen={toggleDropdown}
        />
      )}

      <nav
        aria-label={t('nav.mainNavigation')}
        className="flex flex-col gap-0.5"
      >
        {navItems.map(({ key, to, end, labelKey, Icon }) => {
          const label = t(labelKey)
          const badgeCount = key === 'settings' ? invitations.length : 0
          const ariaLabel =
            badgeCount > 0
              ? `${label}, ${t('invitations.sectionTitle')}: ${badgeCount}`
              : undefined
          const { count, loading } = getCount(key)

          return (
            <SidebarLink
              key={key}
              to={to}
              end={end}
              label={label}
              Icon={Icon}
              folded={folded}
              count={count}
              countLoading={loading}
              badgeCount={badgeCount}
              ariaLabel={ariaLabel}
            />
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-4">
        {!isLoadingHouseholds && !isGated && (
          <ActivityCards
            folded={folded}
            recipes={recipes}
            recipesLoading={recipesLoading}
            imports={imports}
            hideImports={hideImports}
          />
        )}
        {isLoadingHouseholds && !hideNextMeal && (
          <NextMealCardSkeleton compact={folded} />
        )}
        {!isLoadingHouseholds && !isGated && !hideNextMeal && (
          <NextMealCard compact={folded} />
        )}
        <HelpMenu folded={folded} />
        <SidebarUserRow folded={folded} />
      </div>

      {!isLoadingHouseholds && !isGated && (
        <HouseholdDropdown
          open={dropdownOpen}
          folded={folded}
          anchorRef={cardRef}
          onClose={closeDropdown}
        />
      )}
    </aside>
  )
}

export default memo(Sidebar)
