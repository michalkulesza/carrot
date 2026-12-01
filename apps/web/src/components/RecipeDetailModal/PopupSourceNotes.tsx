import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface PopupSourceNotesProps {
  notes: string
  desktop: boolean
}

const PopupSourceNotes = ({ notes, desktop }: PopupSourceNotesProps) => {
  const { t } = useTranslation()
  const bodyId = useId()
  const bodyRef = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)

  useEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const measure = () => {
      if (!expanded) setOverflowing(body.scrollHeight > body.clientHeight + 1)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(body)

    return () => observer.disconnect()
  }, [notes, expanded])

  const clampClass = expanded ? '' : 'line-clamp-6'
  const toggleLabel = expanded ? t('common.showLess') : t('common.showMore')

  return (
    <section
      aria-labelledby={`${bodyId}-title`}
      className={`flex flex-col gap-2 ${desktop ? '' : 'pt-1.5'}`}
    >
      <h3
        id={`${bodyId}-title`}
        className="text-xs font-bold uppercase tracking-[0.07em] text-[#8C8A99]"
      >
        {t('recipes.sourceNotes')}
      </h3>
      <p
        ref={bodyRef}
        id={bodyId}
        className={`whitespace-pre-line break-words text-[#1F1D2B] ${clampClass} ${
          desktop ? 'text-sm' : 'text-base'
        }`}
      >
        {notes}
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={() => setExpanded((prev) => !prev)}
          className="self-start rounded text-sm font-bold text-[#E8894A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8894A]/40"
        >
          {toggleLabel}
        </button>
      )}
    </section>
  )
}

export default PopupSourceNotes
