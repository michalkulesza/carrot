import { AnimatePresence } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import PopupSurface from '../../components/PopupSurface'
import { getFullDeleteLabel } from '@carrot/shared/utils/recipeDeleteLabels'

interface MyRecipeRowMenuProps {
  busy: boolean
  showDeleteFromHousehold: boolean
  householdName?: string
  onAddToHousehold: () => void
  onDeleteFromHousehold: () => void
  onDeleteEverywhere: () => void
}

// Renders into document.body via portal so overflow:hidden ancestors can't clip it
const MyRecipeRowMenu = ({
  busy,
  showDeleteFromHousehold,
  householdName,
  onAddToHousehold,
  onDeleteFromHousehold,
  onDeleteEverywhere,
}: MyRecipeRowMenuProps) => {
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

  const handleAddToHouseholdClick = useCallback(() => {
    setOpen(false)
    onAddToHousehold()
  }, [onAddToHousehold])

  const handleDeleteFromHouseholdClick = useCallback(() => {
    setOpen(false)
    onDeleteFromHousehold()
  }, [onDeleteFromHousehold])

  const handleDeleteEverywhereClick = useCallback(() => {
    setOpen(false)
    onDeleteEverywhere()
  }, [onDeleteEverywhere])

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
        disabled={busy}
        onClick={openMenu}
        className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-tertiary hover:text-ink-secondary hover:bg-control transition-colors text-base leading-none disabled:opacity-50 cursor-pointer disabled:cursor-default"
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
              className="w-52 rounded-xl bg-surface-raised shadow-xl border border-divider py-1"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="w-full text-left px-4 py-2 text-sm hover:bg-surface-card transition-colors cursor-pointer"
                onClick={handleAddToHouseholdClick}
              >
                {t('recipes.addToHousehold')}
              </button>
              {showDeleteFromHousehold && (
                <button
                  className="w-full text-left px-4 py-2 text-sm text-danger-ink hover:bg-danger-tint transition-colors cursor-pointer"
                  onClick={handleDeleteFromHouseholdClick}
                >
                  {t('recipes.deleteFromHousehold', { name: householdName })}
                </button>
              )}
              <button
                className="w-full text-left px-4 py-2 text-sm text-danger-ink hover:bg-danger-tint transition-colors cursor-pointer"
                onClick={handleDeleteEverywhereClick}
              >
                {getFullDeleteLabel(
                  t,
                  showDeleteFromHousehold ? householdName : null
                )}
              </button>
            </PopupSurface>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}

export default MyRecipeRowMenu
