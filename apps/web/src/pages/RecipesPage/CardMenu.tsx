import { AnimatePresence } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import PopupSurface from '../../components/PopupSurface'

interface CardMenuProps {
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}

const CardMenu = ({ onView, onEdit, onDelete }: CardMenuProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)

    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  const handleToggleOpen = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    setOpen((v) => !v)
  }, [])

  const handleView = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      setOpen(false)
      onView()
    },
    [onView]
  )

  const handleEdit = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      setOpen(false)
      onEdit()
    },
    [onEdit]
  )

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      setOpen(false)
      onDelete()
    },
    [onDelete]
  )

  return (
    <div ref={ref} className="relative self-center">
      <button
        type="button"
        onClick={handleToggleOpen}
        className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-tertiary hover:text-ink-secondary hover:bg-control transition-colors text-base leading-none"
        aria-label={t('recipes.recipeActions')}
      >
        ⋯
      </button>
      <AnimatePresence>
        {open && (
          <PopupSurface className="absolute right-0 top-9 z-50 w-36 rounded-xl bg-surface-raised shadow-xl border border-divider py-1 overflow-hidden">
            <button
              className="w-full text-left px-4 py-2.5 text-sm hover:bg-surface-card transition-colors"
              onClick={handleView}
            >
              {t('common.view')}
            </button>
            <button
              className="w-full text-left px-4 py-2.5 text-sm hover:bg-surface-card transition-colors"
              onClick={handleEdit}
            >
              {t('common.edit')}
            </button>
            <button
              className="w-full text-left px-4 py-2.5 text-sm text-danger hover:bg-danger-tint transition-colors"
              onClick={handleDelete}
            >
              {t('common.delete')}
            </button>
          </PopupSurface>
        )}
      </AnimatePresence>
    </div>
  )
}

export default CardMenu
