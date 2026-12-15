import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import WeekAddToListPopover from '../../components/AddToListPopover/WeekAddToListPopover'
import { ADD_TO_LIST_TRIGGER_ATTRIBUTE } from '../../components/AddToListPopover/usePopoverBehavior'
import ContextMenuIcon from '../../components/ContextMenu/ContextMenuIcon'
import { useMenuTrigger } from '../../components/ContextMenu/useMenuTrigger'

interface AddWeekButtonProps {
  /** Distinct recipes planned in the selected week. */
  recipes: RecipeOut[]
  rangeLabel: string
}

/** "Add week to list": opens the multi-recipe add-to-list popover for the selected week. */
const AddWeekButton = ({ recipes, rangeLabel }: AddWeekButtonProps) => {
  const { t } = useTranslation()
  const { anchor, isOpen, close, toggle } = useMenuTrigger()

  return (
    <>
      <button
        type="button"
        disabled={recipes.length === 0}
        aria-label={t('mealPlan.addWeekToList')}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={toggle}
        {...{ [ADD_TO_LIST_TRIGGER_ATTRIBUTE]: '' }}
        className="flex h-[42px] cursor-pointer items-center gap-2 rounded-[13px] bg-surface-raised px-3.5 text-sm font-bold text-ink ring-1 ring-inset ring-line transition-colors hover:bg-control focus-visible:outline-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-50 disabled:hover:bg-surface-raised motion-reduce:transition-none"
      >
        <ContextMenuIcon
          path="M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01"
          size={18}
        />
        <span className="hidden xl:inline">{t('mealPlan.addWeekToList')}</span>
      </button>
      {anchor && (
        <WeekAddToListPopover
          recipes={recipes}
          title={t('mealPlan.addWeekToList')}
          subtitle={rangeLabel}
          anchor={anchor}
          onClose={close}
        />
      )}
    </>
  )
}

export default AddWeekButton
