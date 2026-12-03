import { AnimatePresence } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import PopupSurface from '../PopupSurface'

interface RowMenuProps {
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}

// Renders into document.body via portal so overflow:hidden on the table can't clip it
const RowMenu = ({ onView, onEdit, onDelete }: RowMenuProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, right: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const openMenu = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    setPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right })
    setOpen(true)
  }, [])

  const handleViewClick = useCallback(() => {
    setOpen(false)
    onView()
  }, [onView])

  const handleEditClick = useCallback(() => {
    setOpen(false)
    onEdit()
  }, [onEdit])

  const handleDeleteClick = useCallback(() => {
    setOpen(false)
    onDelete()
  }, [onDelete])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (
        menuRef.current?.contains(e.target as Node) ||
        triggerRef.current?.contains(e.target as Node)
      )
        return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)

    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const menuStyle = {
    position: 'fixed' as const,
    top: pos.top,
    right: pos.right,
    zIndex: 9999,
  }

  return (
    <div className="flex items-center justify-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={openMenu}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-placeholder font-extrabold hover:text-ink-body hover:bg-control transition-colors text-base leading-none"
        aria-label={t('recipes.rowActions')}
      >
        ⋯
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <PopupSurface
              ref={menuRef}
              style={menuStyle}
              className="w-36 rounded-xl bg-surface-raised shadow-xl border border-divider py-1"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="w-full text-left px-4 py-2 text-sm hover:bg-surface-card transition-colors"
                onClick={handleViewClick}
              >
                {t('common.view')}
              </button>
              <button
                className="w-full text-left px-4 py-2 text-sm hover:bg-surface-card transition-colors"
                onClick={handleEditClick}
              >
                {t('common.edit')}
              </button>
              <button
                className="w-full text-left px-4 py-2 text-sm text-danger hover:bg-danger-tint transition-colors"
                onClick={handleDeleteClick}
              >
                {t('common.delete')}
              </button>
            </PopupSurface>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}

export default RowMenu
