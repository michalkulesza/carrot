import { useId, useRef, type ReactNode } from 'react'
import { useIsPresent } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import ConversionLegend from './ConversionLegend'
import IngredientChecklist, {
  type IngredientChecklistProps,
} from './IngredientChecklist'
import { FOCUS_RING } from '../../utils/focusRing'
import PopupStepper from './PopupStepper'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import PopupSurface from '../PopupSurface'

interface RecipeIngredientsSheetProps extends IngredientChecklistProps {
  servings: number | null
  onDecreaseServings: () => void
  onIncreaseServings: () => void
  allClaimed: boolean
  onAddAll: () => void
  onToggleShoppingMode: () => void
  onClose: () => void
  notice?: ReactNode
}

const RecipeIngredientsSheet = ({
  servings,
  onDecreaseServings,
  onIncreaseServings,
  allClaimed,
  onAddAll,
  onToggleShoppingMode,
  onClose,
  notice,
  ...checklist
}: RecipeIngredientsSheetProps) => {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const isPresent = useIsPresent()
  // Esc closes only this sheet: the hook stops the key before the recipe modal underneath sees it.
  useDialogFocus(dialogRef, { isOpen: isPresent, onClose })

  return (
    <PopupSurface
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="absolute inset-0 z-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <PopupSurface className="absolute inset-x-0 bottom-0 z-raised flex max-h-[78%] flex-col rounded-t-3xl bg-surface-raised shadow-sheet">
        <div className="flex justify-center pb-1 pt-2.5">
          <div className="h-1.25 w-10 rounded-full bg-line-strong" />
        </div>
        <div className="flex items-center gap-2.5 border-b border-line px-5 pb-3 pt-2">
          <div className="flex flex-1 flex-col">
            <h2 id={titleId} className="text-title font-extrabold">
              {t('recipes.sectionIngredients')}
            </h2>
            {servings !== null && (
              <span className="text-meta font-semibold text-ink-tertiary">
                {t('recipes.ingredientsForServings', { count: servings })}
              </span>
            )}
          </div>
          {servings !== null && (
            <PopupStepper
              servings={servings}
              onDecrease={onDecreaseServings}
              onIncrease={onIncreaseServings}
              desktop={false}
            />
          )}
        </div>
        <div className="flex-1 overflow-auto overscroll-contain px-5 py-1 [scrollbar-width:none]">
          {checklist.conversionLegend && (
            <ConversionLegend
              unitSystem={checklist.unitSystem}
              className="py-2"
            />
          )}
          <IngredientChecklist {...checklist} desktop={false} />
          {notice && <div className="py-3">{notice}</div>}
        </div>
        <div className="flex gap-2.5 px-4 pb-7.5 pt-3">
          {checklist.shoppingMode && !allClaimed && (
            <button
              type="button"
              onClick={onAddAll}
              className={`flex h-(--size-control) flex-1 cursor-pointer items-center justify-center rounded-control border border-line text-body font-extrabold text-action-ink transition-colors hover:bg-action-tint motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {t('shoppingList.addAll')}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleShoppingMode}
            className={`flex h-(--size-control) flex-1 cursor-pointer items-center justify-center rounded-control border text-body font-extrabold transition-colors motion-reduce:transition-none ${FOCUS_RING} ${
              checklist.shoppingMode
                ? 'border-action bg-action text-action-foreground hover:bg-action-hover'
                : 'border-line text-action-ink hover:bg-action-tint'
            }`}
          >
            {checklist.shoppingMode
              ? t('shoppingList.doneAdding')
              : t('shoppingList.addToList')}
          </button>
        </div>
      </PopupSurface>
      {/* Last in tab order so focus lands in the sheet first; a tap outside the sheet closes it. */}
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0 bg-black/45"
      />
    </PopupSurface>
  )
}

export default RecipeIngredientsSheet
