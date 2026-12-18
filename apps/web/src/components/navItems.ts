import type { ComponentType } from 'react'
import { Book, Calendar, Home, Settings, ShoppingCart } from 'react-feather'

export interface NavItem {
  key: string
  to?: string
  end?: boolean
  labelKey: string
  Icon: ComponentType<{ size?: number; className?: string }>
}

/** The main sections, in sidebar order. Shared by the sidebar and the session-loading skeleton. */
export const NAV_ITEMS: NavItem[] = [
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
