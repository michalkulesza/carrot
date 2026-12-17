import { AnimatePresence } from 'framer-motion'
import { useEffect, useId, useRef, useState } from 'react'
import PopupSurface from './PopupSurface'
import { FOCUS_RING } from '../utils/focusRing'

export interface NutritionBoxGridItem {
  label: string
  value: string
  accessibilityLabel: string
  showDisclaimer?: boolean
  blurred?: boolean
}

interface NutritionBoxGridProps {
  items: NutritionBoxGridItem[]
  editing: boolean
  onChangeValue?: (index: number, value: string) => void
  disclaimerText: string
}

interface NutritionBoxEditableProps {
  item: NutritionBoxGridItem
  onChangeValue: (value: string) => void
}

const NutritionBoxEditable = ({
  item,
  onChangeValue,
}: NutritionBoxEditableProps) => (
  <div className="flex flex-col items-center justify-center rounded-field bg-control px-2 py-2 min-w-0 focus-within:outline-2 focus-within:outline-action">
    <input
      type="number"
      value={item.value}
      onChange={(e) => onChangeValue(e.target.value)}
      placeholder="—"
      aria-label={item.accessibilityLabel}
      className="w-full bg-transparent text-ink font-semibold text-input text-center focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
    />
    <span className="mt-1 text-xs text-ink-secondary truncate max-w-full">
      {item.label}
    </span>
  </div>
)

interface NutritionBoxDisplayProps {
  item: NutritionBoxGridItem
  expanded: boolean
  popupId: string
  onToggle: () => void
}

const NutritionBoxDisplay = ({
  item,
  expanded,
  popupId,
  onToggle,
}: NutritionBoxDisplayProps) => {
  const displayValue = item.value !== '' ? item.value : '—'

  if (item.showDisclaimer !== true) {
    return (
      <div className="flex flex-col items-center justify-center rounded-field bg-control px-2 py-2 min-w-0">
        <span
          className={`text-body font-semibold text-ink ${item.blurred ? 'blur-[4px] select-none' : ''}`}
        >
          {displayValue}
        </span>
        <span className="mt-1 text-xs text-ink-secondary truncate max-w-full">
          {item.label}
        </span>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={item.accessibilityLabel}
      aria-expanded={expanded}
      aria-controls={expanded ? popupId : undefined}
      className={`w-full flex cursor-pointer flex-col items-center justify-center rounded-field bg-control px-2 py-2 min-w-0 hover:bg-control-hover transition-colors motion-reduce:transition-none ${FOCUS_RING}`}
    >
      <span
        className={`text-body font-semibold text-ink ${item.blurred ? 'blur-[4px] select-none' : ''}`}
      >
        {displayValue}
      </span>
      <span className="mt-1 text-xs text-ink-secondary truncate max-w-full">
        {item.label}
      </span>
    </button>
  )
}

const NutritionDisclaimer = ({ id, text }: { id: string; text: string }) => (
  <PopupSurface
    id={id}
    className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-48 rounded-lg border border-line bg-surface-raised p-2.5 text-xs text-ink-secondary shadow-lg z-sticky"
  >
    {text}
  </PopupSurface>
)

const NutritionBoxGrid = ({
  items,
  editing,
  onChangeValue,
  disclaimerText,
}: NutritionBoxGridProps) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const popupId = useId()
  const gridColumnsClass =
    items.length === 6
      ? 'grid-cols-3'
      : items.length === 4
        ? 'grid-cols-4'
        : 'grid-cols-5'

  // Entering edit mode closes any open popup.
  if (editing && openIndex !== null) setOpenIndex(null)

  useEffect(() => {
    const container = containerRef.current
    if (openIndex === null || !container) return

    // pointerdown (not mousedown) so touch and pen dismiss it too.
    const handleClickOutside = (e: PointerEvent) => {
      if (!container.contains(e.target as Node)) setOpenIndex(null)
    }
    // Escape closes just this popup; stopping it here keeps a surrounding dialog open.
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return

      e.preventDefault()
      e.stopPropagation()
      setOpenIndex(null)
    }
    document.addEventListener('pointerdown', handleClickOutside)
    container.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handleClickOutside)
      container.removeEventListener('keydown', handleKeyDown)
    }
  }, [openIndex])

  return (
    <div
      className={`flex-1 grid ${gridColumnsClass} gap-2 min-w-0`}
      ref={containerRef}
    >
      {items.map((item, i) => (
        <div key={item.label} className="relative min-w-0">
          {editing ? (
            <NutritionBoxEditable
              item={item}
              onChangeValue={(value) => onChangeValue?.(i, value)}
            />
          ) : (
            <NutritionBoxDisplay
              item={item}
              expanded={openIndex === i}
              popupId={popupId}
              onToggle={() => setOpenIndex((v) => (v === i ? null : i))}
            />
          )}
          <AnimatePresence>
            {openIndex === i && (
              <NutritionDisclaimer id={popupId} text={disclaimerText} />
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  )
}

export default NutritionBoxGrid
