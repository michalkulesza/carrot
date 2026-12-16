import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MoreHorizontal } from 'react-feather'
import type { MealPlanEntry } from '@carrot/shared/types'
import AddToListPopover from '../../components/AddToListPopover'
import { ADD_TO_LIST_TRIGGER_ATTRIBUTE } from '../../components/AddToListPopover/usePopoverBehavior'
import ContextMenu, {
  CONTEXT_MENU_TRIGGER_ATTRIBUTE,
} from '../../components/ContextMenu'
import { toAnchor } from '../../components/ContextMenu/helpers'
import type { ContextMenuAnchor } from '../../components/ContextMenu/types'
import { entryTitle } from '../MealPlanPage/dishEntry'
import { formatDayShort } from './helpers'
import { useDishMenu } from './useDishMenu'

const TRIGGER_PROPS = {
  [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '',
  [ADD_TO_LIST_TRIGGER_ATTRIBUTE]: '',
}

interface DishMenuButtonProps {
  entry: MealPlanEntry
  todayIso: string
  weekStartDay: number
  locale: string
  iconSize: number
  /** Sizing, colours and focus ring of the trigger. */
  className: string
}

/** A ··· button with the dish menu and its "Add to shopping list" popover, for one planned dish. */
const DishMenuButton = ({
  entry,
  todayIso,
  weekStartDay,
  locale,
  iconSize,
  className,
}: DishMenuButtonProps) => {
  const { t } = useTranslation()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [menuAnchor, setMenuAnchor] = useState<ContextMenuAnchor | null>(null)
  const [listAnchor, setListAnchor] = useState<ContextMenuAnchor | null>(null)
  const label = t('webHome.dishMenu.moreFor', { title: entryTitle(entry) })

  const openList = useCallback(() => {
    if (buttonRef.current)
      setListAnchor(toAnchor(buttonRef.current.getBoundingClientRect()))
  }, [])
  const items = useDishMenu({
    entry,
    todayIso,
    weekStartDay,
    onAddToList: openList,
  })

  const toggleMenu = () => {
    if (!buttonRef.current) return

    const anchor = toAnchor(buttonRef.current.getBoundingClientRect())
    setListAnchor(null)
    setMenuAnchor((current) => (current ? null : anchor))
  }
  const closeMenu = useCallback(() => setMenuAnchor(null), [])
  // The popover opens from a menu row that has already unmounted, so hand focus back to the button.
  const closeList = useCallback(() => {
    setListAnchor(null)
    buttonRef.current?.focus()
  }, [])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        {...TRIGGER_PROPS}
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={menuAnchor !== null}
        aria-label={label}
        title={label}
        className={className}
      >
        <MoreHorizontal size={iconSize} aria-hidden="true" />
      </button>
      {menuAnchor && (
        <ContextMenu
          items={items}
          anchor={menuAnchor}
          ariaLabel={label}
          onClose={closeMenu}
        />
      )}
      {listAnchor && entry.recipe && (
        <AddToListPopover
          recipeId={entry.recipe.id}
          initialRecipe={entry.recipe}
          contextLabel={formatDayShort(entry.date, locale)}
          anchor={listAnchor}
          onClose={closeList}
        />
      )}
    </>
  )
}

export default DishMenuButton
