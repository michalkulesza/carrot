import { useCallback, type KeyboardEvent } from 'react'
import ContextMenuIcon from '../../ContextMenuIcon'
import { stepChoice } from '../../helpers'
import type { ContextMenuInlineChoice } from '../../types'

interface ContextMenuChoiceRowProps {
  choice: ContextMenuInlineChoice
}

const SEGMENT_CLASS =
  'h-6 cursor-pointer rounded-[7px] px-2.25 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-action'
const SEGMENT_ACTIVE = 'bg-menu-segment text-ink shadow-segment'
const SEGMENT_IDLE = 'text-ink-secondary hover:text-menu-ink'

/** Row with a segmented control. Left/Right change the option; Up/Down leave the row. */
const ContextMenuChoiceRow = ({ choice }: ContextMenuChoiceRowProps) => {
  const { options, value, onChange } = choice
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.id === value)
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => {
      const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (delta === 0) return

      // The panel would otherwise treat these as "open / close submenu".
      e.preventDefault()
      e.stopPropagation()
      const target = options[stepChoice(activeIndex, delta, options.length)]
      if (!target || target.id === value) return

      onChange(target.id)
      e.currentTarget.parentElement
        ?.querySelector<HTMLElement>(
          `[data-option-id="${CSS.escape(target.id)}"]`
        )
        ?.focus()
    },
    [activeIndex, onChange, options, value]
  )

  return (
    <div
      role="presentation"
      className="flex items-center gap-2.5 rounded-badge px-2.5 py-2"
    >
      {choice.iconPath && (
        <ContextMenuIcon
          path={choice.iconPath}
          className="text-ink-secondary"
        />
      )}
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-menu-ink">
        {choice.label}
      </span>
      <div
        role="group"
        aria-label={choice.label}
        className="flex shrink-0 gap-0.5 rounded-badge bg-overlay-hover p-0.5"
      >
        {options.map((option, index) => (
          <button
            key={option.id}
            type="button"
            role="menuitemradio"
            aria-checked={index === activeIndex}
            data-item-id={`${choice.id}:${option.id}`}
            data-option-id={option.id}
            data-choice-stop={index === activeIndex ? '' : undefined}
            tabIndex={-1}
            onClick={() => onChange(option.id)}
            onKeyDown={handleKeyDown}
            className={`${SEGMENT_CLASS} ${index === activeIndex ? SEGMENT_ACTIVE : SEGMENT_IDLE}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default ContextMenuChoiceRow
