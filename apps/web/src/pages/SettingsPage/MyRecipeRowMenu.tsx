import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { getFullDeleteLabel } from '@carrot/shared/utils/recipeDeleteLabels'
import ContextMenu, {
  CONTEXT_MENU_TRIGGER_ATTRIBUTE,
} from '../../components/ContextMenu'
import type { ContextMenuEntry } from '../../components/ContextMenu/types'
import { useRowMenu } from '../../components/RecipesTable/useRowMenu'

// Icon paths from the "App - Menu" design (24x24 stroke icons).
const ADD_ICON = 'M12 5v14M5 12h14'
const DELETE_ICON = 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'

interface MyRecipeRowMenuProps {
  busy: boolean
  showDeleteFromHousehold: boolean
  householdName?: string
  onAddToHousehold: () => void
  onDeleteFromHousehold: () => void
  onDeleteEverywhere: () => void
}

const TRIGGER_CLASS =
  'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-base leading-none text-ink-tertiary transition-colors motion-reduce:transition-none hover:bg-control hover:text-ink-secondary focus-visible:bg-control focus-visible:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-50'

const MyRecipeRowMenu = ({
  busy,
  showDeleteFromHousehold,
  householdName,
  onAddToHousehold,
  onDeleteFromHousehold,
  onDeleteEverywhere,
}: MyRecipeRowMenuProps) => {
  const { t } = useTranslation()
  const { menu, toggleFromButton, close } = useRowMenu()

  const items = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'add-to-household',
        label: t('recipes.addToHousehold'),
        iconPath: ADD_ICON,
        onSelect: onAddToHousehold,
      },
      { id: 'separator-destructive', separator: true },
      ...(showDeleteFromHousehold
        ? [
            {
              id: 'delete-from-household',
              label: t('recipes.deleteFromHousehold', { name: householdName }),
              iconPath: DELETE_ICON,
              destructive: true,
              onSelect: onDeleteFromHousehold,
            },
          ]
        : []),
      {
        id: 'delete-everywhere',
        label: getFullDeleteLabel(
          t,
          showDeleteFromHousehold ? householdName : null
        ),
        iconPath: DELETE_ICON,
        destructive: true,
        onSelect: onDeleteEverywhere,
      },
    ],
    [
      t,
      showDeleteFromHousehold,
      householdName,
      onAddToHousehold,
      onDeleteFromHousehold,
      onDeleteEverywhere,
    ]
  )

  return (
    <div className="flex items-center justify-center">
      <button
        type="button"
        {...{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        disabled={busy}
        onClick={toggleFromButton}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        aria-label={t('recipes.rowActions')}
        className={`${TRIGGER_CLASS} ${menu ? 'bg-control text-ink' : ''}`}
      >
        ⋯
      </button>
      {menu && (
        <ContextMenu
          key={menu.key}
          items={items}
          anchor={menu.anchor}
          ariaLabel={t('recipes.rowActions')}
          onClose={close}
        />
      )}
    </div>
  )
}

export default MyRecipeRowMenu
