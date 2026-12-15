import { useMemo, type ReactNode } from 'react'
import ContextMenu from '..'
import type { ContextMenuEntry } from '../types'
import { useMenuTrigger } from '../useMenuTrigger'

export interface MenuSelectOption {
  id: string
  label: string
  /** Leading node (avatar, dot), shown in the trigger and the menu row. */
  icon?: ReactNode
}

interface MenuSelectProps {
  /** Accessible name of the control, also the menu's label. */
  label: string
  value: string
  options: MenuSelectOption[]
  onChange: (id: string) => void
  disabled?: boolean
  /** `field`: filled input look. `bare`: only `className` styles the trigger. */
  variant?: 'field' | 'bare'
  /** Extra trigger classes; `field` defaults to full width. */
  className?: string
  /** The menu is at least this wide (px); otherwise it matches the trigger. */
  minMenuWidth?: number
  /** `below-end` right-aligns the menu with the trigger; `below-start` left-aligns it. */
  placement?: 'below-end' | 'below-start'
}

const FIELD_CLASS =
  'flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-control px-3 text-left text-sm font-semibold text-ink transition-colors hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-60 disabled:hover:bg-control motion-reduce:transition-none'

const DEFAULT_MIN_MENU_WIDTH = 160

/** A select built on the shared context menu: the chosen option is ticked, Esc / arrows work as in any menu. */
const MenuSelect = ({
  label,
  value,
  options,
  onChange,
  disabled = false,
  variant = 'field',
  className,
  minMenuWidth = DEFAULT_MIN_MENU_WIDTH,
  placement = 'below-end',
}: MenuSelectProps) => {
  const { anchor, isOpen, close, triggerProps } = useMenuTrigger()
  const selected = options.find((option) => option.id === value) ?? options[0]

  const items = useMemo<ContextMenuEntry[]>(
    () =>
      options.map((option) => ({
        id: option.id,
        label: option.label,
        icon: option.icon,
        checked: option.id === selected?.id,
        onSelect: () => {
          if (option.id !== selected?.id) onChange(option.id)
        },
      })),
    [options, selected?.id, onChange]
  )

  if (!selected) return null

  const base =
    variant === 'field' ? `${FIELD_CLASS} ${className ?? 'w-full'}` : className

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label}: ${selected.label}`}
        {...triggerProps}
        className={base}
      >
        {selected.icon && (
          <span className="flex shrink-0 items-center">{selected.icon}</span>
        )}
        <span className="min-w-0 flex-1 truncate">{selected.label}</span>
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 text-ink-tertiary transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {anchor && !disabled && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={label}
          width={Math.max(Math.round(anchor.right - anchor.left), minMenuWidth)}
          placement={placement}
          onClose={close}
        />
      )}
    </>
  )
}

export default MenuSelect
