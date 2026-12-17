import { useCallback, useRef, type KeyboardEvent } from 'react'

export interface SegmentedControlOption<T extends string> {
  value: T
  label: string
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedControlOption<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
}

const NEXT_KEYS = ['ArrowRight', 'ArrowDown']
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp']

const getKeyStep = (key: string) => {
  if (NEXT_KEYS.includes(key)) return 1
  if (PREVIOUS_KEYS.includes(key)) return -1

  return 0
}

const getSegmentClassName = (active: boolean) =>
  `cursor-pointer rounded-lg px-3 py-2 text-meta font-extrabold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action lg:px-3.5 lg:py-1.5 ${
    active
      ? 'bg-surface-raised text-ink shadow-segment dark:bg-control-hover'
      : 'text-ink-secondary hover:bg-overlay-hover hover:text-ink'
  }`

const SegmentedControl = <T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) => {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])

  const select = useCallback(
    (next: T) => {
      if (next !== value) onChange(next)
    },
    [onChange, value]
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      const step = getKeyStep(event.key)
      if (step === 0) return

      event.preventDefault()

      const currentIndex = options.findIndex((option) => option.value === value)
      const nextIndex = (currentIndex + step + options.length) % options.length

      const nextOption = options[nextIndex]
      if (nextOption) select(nextOption.value)
      buttonRefs.current[nextIndex]?.focus()
    },
    [options, select, value]
  )

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`flex rounded-field bg-control p-0.75 ${className}`}
    >
      {options.map((option, index) => {
        const active = option.value === value

        return (
          <button
            key={option.value}
            ref={(element) => {
              buttonRefs.current[index] = element
            }}
            type="button"
            role="radio"
            onKeyDown={handleKeyDown}
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => select(option.value)}
            className={getSegmentClassName(active)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export default SegmentedControl
