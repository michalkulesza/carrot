import { useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useDialogFocus } from '../../hooks/useDialogFocus'

interface PickerSheetProps {
  children: ReactNode
  onClose: () => void
}

/** Right-hand sheet that hosts the picker below lg, where the side panel column is hidden. */
const PickerSheet = ({ children, onClose }: PickerSheetProps) => {
  const { t } = useTranslation()
  const sheetRef = useRef<HTMLDivElement>(null)

  // Escape closes only the topmost layer: with a menu open on top of the sheet, the menu closes
  // first. The page behind is inert while the sheet is open, and focus returns to the opener.
  useDialogFocus(sheetRef, { isOpen: true, onClose })

  return createPortal(
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('mealPlan.addDish')}
      className="fixed inset-0 z-modal flex justify-end"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <div className="relative flex h-full w-[min(420px,100vw)] flex-col overflow-hidden overscroll-contain bg-surface-raised shadow-sheet">
        {children}
      </div>
    </div>,
    document.body
  )
}

export default PickerSheet
