import type { ComponentType } from 'react'
import { NavLink } from 'react-router-dom'
import InvitationCountBadge from '../../InvitationCountBadge'
import SidebarCount from '../SidebarCount'
import { FOCUS_RING, HOVER_WASH, getFadeClass } from '../styles'

interface SidebarLinkProps {
  to?: string
  end?: boolean
  label: string
  Icon: ComponentType<{ size?: number; className?: string }>
  folded: boolean
  count?: number | null
  countLoading?: boolean
  badgeCount?: number
  ariaLabel?: string
  compact?: boolean
}

const ITEM_BASE = `flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 ${FOCUS_RING}`
const INACTIVE = `font-medium text-sidebar-ink ${HOVER_WASH}`
const INERT = 'font-medium text-sidebar-ink cursor-default'
const ACTIVE =
  'bg-sidebar-active font-semibold text-sidebar-active-ink shadow-sidebar-active'

const SidebarLink = ({
  to,
  end = false,
  label,
  Icon,
  folded,
  count = null,
  countLoading = false,
  badgeCount = 0,
  ariaLabel,
  compact = false,
}: SidebarLinkProps) => {
  const itemSize = compact ? 'h-9 text-sm' : 'h-10 text-[15px]'
  const iconSize = compact ? 18 : 19
  const title = folded ? label : undefined
  const hasCount = count !== null || countLoading

  const renderContent = (isActive: boolean) => (
    <>
      <span className="relative shrink-0">
        <Icon
          size={iconSize}
          className={
            isActive ? 'text-sidebar-active-icon' : 'text-sidebar-icon'
          }
        />
        {folded && (
          <InvitationCountBadge
            count={badgeCount}
            className="absolute -right-2 -top-2"
          />
        )}
      </span>
      <span aria-hidden={folded} className={getFadeClass(folded)}>
        {label}
      </span>
      {hasCount ? (
        <span className={`ml-auto flex ${getFadeClass(folded)}`}>
          <SidebarCount
            count={count}
            loading={countLoading}
            className={
              isActive ? 'text-sidebar-active-ink' : 'text-sidebar-icon'
            }
          />
        </span>
      ) : (
        !folded && (
          <InvitationCountBadge count={badgeCount} className="ml-auto" />
        )
      )}
    </>
  )

  if (to === undefined) {
    return (
      <button
        type="button"
        aria-disabled="true"
        title={title}
        aria-label={folded ? label : undefined}
        className={`${ITEM_BASE} ${itemSize} ${INERT}`}
      >
        {renderContent(false)}
      </button>
    )
  }

  return (
    <NavLink
      to={to}
      end={end}
      title={title}
      aria-label={ariaLabel ?? (folded ? label : undefined)}
      className={({ isActive }) =>
        `${ITEM_BASE} ${itemSize} ${isActive ? `${ACTIVE} cursor-pointer` : INACTIVE}`
      }
    >
      {({ isActive }) => renderContent(isActive)}
    </NavLink>
  )
}

export default SidebarLink
