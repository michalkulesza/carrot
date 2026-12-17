import { useCallback, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../utils/focusRing'
import { buildColorSwatchStyle, PRESET_COLORS } from './helpers'

type SwatchSize = 'sm' | 'md'

interface ColorSwatchPickerProps {
  value: string
  onChange: (color: string) => void
  /** Accessible name of the group (for example "Colour"). */
  ariaLabel: string
  size?: SwatchSize
  disabled?: boolean
  className?: string
}

const SIZE_CLASSES: Record<SwatchSize, string> = {
  sm: 'size-7',
  md: 'size-8',
}

const NEXT_KEYS = ['ArrowRight', 'ArrowDown']
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp']

/**
 * Household colour choice as a radio group: one tab stop, arrow keys move and select (as in
 * `SegmentedControl`), each swatch has a translated colour name, and the selected one also
 * carries a tick so the state is not colour-only.
 */
const ColorSwatchPicker = ({
  value,
  onChange,
  ariaLabel,
  size = 'md',
  disabled = false,
  className = '',
}: ColorSwatchPickerProps) => {
  const { t } = useTranslation()
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])
  const selectedIndex = PRESET_COLORS.indexOf(value)
  // A colour outside the presets leaves nothing selected: keep the group reachable by Tab.
  const tabStopIndex = selectedIndex === -1 ? 0 : selectedIndex

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      let nextIndex: number
      const count = PRESET_COLORS.length

      if (NEXT_KEYS.includes(event.key)) nextIndex = (tabStopIndex + 1) % count
      else if (PREVIOUS_KEYS.includes(event.key))
        nextIndex = (tabStopIndex - 1 + count) % count
      else if (event.key === 'Home') nextIndex = 0
      else if (event.key === 'End') nextIndex = count - 1
      else return

      event.preventDefault()
      const nextColor = PRESET_COLORS[nextIndex]
      if (nextColor) onChange(nextColor)
      buttonRefs.current[nextIndex]?.focus()
    },
    [onChange, tabStopIndex]
  )

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`flex flex-wrap gap-2 ${className}`}
    >
      {PRESET_COLORS.map((color, index) => {
        const selected = color === value

        return (
          <button
            key={color}
            ref={(element) => {
              buttonRefs.current[index] = element
            }}
            type="button"
            role="radio"
            onKeyDown={handleKeyDown}
            aria-checked={selected}
            aria-label={t(`a11y.account.colors.${color.slice(1)}`)}
            tabIndex={index === tabStopIndex ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(color)}
            style={buildColorSwatchStyle(color, value)}
            className={`flex ${SIZE_CLASSES[size]} cursor-pointer items-center justify-center rounded-full border-2 text-white transition-transform hover:scale-110 motion-reduce:transition-none ${FOCUS_RING}`}
          >
            {selected && (
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default ColorSwatchPicker
