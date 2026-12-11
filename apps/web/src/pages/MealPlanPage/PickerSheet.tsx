import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

interface PickerSheetProps {
  children: ReactNode
  onClose: () => void
}

/** Right-hand sheet that hosts the picker below lg, where the side panel column is hidden. */
const PickerSheet = ({ children, onClose }: PickerSheetProps) => {
  const { t } = useTranslation()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)

    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-modal flex justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('mealPlan.addDish')}
        className="relative flex h-full w-[min(420px,100vw)] flex-col overflow-hidden bg-surface-raised shadow-sheet"
      >
        {children}
      </div>
    </div>,
    document.body
  )
}

export default PickerSheet
