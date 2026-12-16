import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { getFullDeleteLabel } from '@carrot/shared/utils/recipeDeleteLabels'
import ContextMenu, {
  CONTEXT_MENU_TRIGGER_ATTRIBUTE,
} from '../../components/ContextMenu'
import type { ContextMenuEntry } from '../../components/ContextMenu/types'
import { useRowMenu } from '../../components/RecipesTable/useRowMenu'

// Icon paths from the "App - Menu" design (24x24 stroke icons).
const DELETE_ICON_PATH = 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'

interface MyRecipeRowMenuProps {
  busy: boolean
  recipeTitle: string
  showDeleteFromHousehold: boolean
  householdName?: string
  onDeleteFromHousehold: () => void
  onDeleteEverywhere: () => void
}

const TRIGGER_CLASS =
  'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-base leading-none text-ink-tertiary transition-colors motion-reduce:transition-none hover:bg-control hover:text-ink-secondary focus-visible:bg-control focus-visible:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action aria-disabled:cursor-default aria-disabled:opacity-50'

const MyRecipeRowMenu = ({
  busy,
  recipeTitle,
  showDeleteFromHousehold,
  householdName,
  onDeleteFromHousehold,
  onDeleteEverywhere,
}: MyRecipeRowMenuProps) => {
  const { t } = useTranslation()
  const { menu, toggleFromButton, close } = useRowMenu()
  const triggerLabel = `${t('recipes.rowActions')}: ${recipeTitle}`

  const items = useMemo<ContextMenuEntry[]>(
    () => [
      ...(showDeleteFromHousehold
        ? [
            {
              id: 'delete-from-household',
              label: t('recipes.deleteFromHousehold', { name: householdName }),
              iconPath: DELETE_ICON_PATH,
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
        iconPath: DELETE_ICON_PATH,
        destructive: true,
        onSelect: onDeleteEverywhere,
      },
    ],
    [
      t,
      showDeleteFromHousehold,
      householdName,
      onDeleteFromHousehold,
      onDeleteEverywhere,
    ]
  )

  return (
    <div className="flex items-center justify-center">
      <button
        type="button"
        {...{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        aria-disabled={busy || undefined}
        onClick={busy ? undefined : toggleFromButton}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        aria-label={triggerLabel}
        className={`${TRIGGER_CLASS} ${menu ? 'bg-control text-ink' : ''}`}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {menu && (
        <ContextMenu
          key={menu.key}
          items={items}
          anchor={menu.anchor}
          ariaLabel={triggerLabel}
          onClose={close}
        />
      )}
    </div>
  )
}

export default MyRecipeRowMenu
