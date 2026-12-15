import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import {
  DEFAULT_SHOPPING_CATEGORIES,
  SHOPPING_CATEGORIES,
  type ShoppingCategory,
} from '@carrot/shared/types'
import { AISLE_STYLES } from '../../ShoppingListPage/aisles'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import { ICON_CHEVRON_DOWN, ICON_CHEVRON_UP } from './icons'
import RowSwitch from './RowSwitch'
import SettingsCard from './SettingsCard'
import SubPageLayout from './SubPageLayout'

/** Enabled categories in their saved order, then the disabled ones, with "other" always last. */
const toDisplayOrder = (categories: ShoppingCategory[]): ShoppingCategory[] => [
  ...categories.filter((category) => category !== 'other'),
  ...SHOPPING_CATEGORIES.filter(
    (category) => category !== 'other' && !categories.includes(category)
  ),
  'other',
]

interface MoveButtonProps {
  label: string
  iconPath: string
  disabled: boolean
  onClick: () => void
}

const MoveButton = ({
  label,
  iconPath,
  disabled,
  onClick,
}: MoveButtonProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="flex size-8 cursor-pointer items-center justify-center rounded-[10px] text-ink-secondary transition-colors enabled:hover:bg-control enabled:hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action disabled:cursor-default disabled:opacity-30 motion-reduce:transition-none"
  >
    <ContextMenuIcon path={iconPath} size={16} />
  </button>
)

const CategoriesPage = () => {
  const { t } = useTranslation()
  const { preferences, update } = usePreferences()
  const { mutate: updatePreferences } = update
  const categories = useMemo(
    () => preferences?.shopping_categories ?? DEFAULT_SHOPPING_CATEGORIES,
    [preferences?.shopping_categories]
  )
  const enabledOrder: ShoppingCategory[] = categories.filter(
    (category) => category !== 'other'
  )
  const displayed = toDisplayOrder(categories)

  const handleToggle = useCallback(
    (category: ShoppingCategory, enabled: boolean) => {
      if (category === 'other') return

      updatePreferences({
        shopping_categories: enabled
          ? [...enabledOrder, category, 'other']
          : categories.filter((candidate) => candidate !== category),
      })
    },
    [categories, enabledOrder, updatePreferences]
  )

  const handleMove = useCallback(
    (category: ShoppingCategory, delta: number) => {
      const index = enabledOrder.indexOf(category)
      const target = index + delta
      if (index === -1 || target < 0 || target >= enabledOrder.length) return

      const reordered = [...enabledOrder]
      reordered.splice(index, 1)
      reordered.splice(target, 0, category)
      updatePreferences({ shopping_categories: [...reordered, 'other'] })
    },
    [enabledOrder, updatePreferences]
  )

  return (
    <SubPageLayout title={t('settings.shoppingCategories')}>
      <p className="text-[13.5px] text-ink-secondary">
        {t('settingsPage.categories.intro')}
      </p>
      <SettingsCard>
        {displayed.map((category) => {
          const locked = category === 'other'
          const enabled = categories.includes(category)
          const position = enabledOrder.indexOf(category)
          const title = t(`shoppingList.categories.${category}`)

          return (
            <div
              key={category}
              className="flex items-center gap-3 px-[18px] py-3.5"
            >
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: AISLE_STYLES[category].dot }}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold text-ink">
                  {title}
                </span>
                {locked && (
                  <span className="mt-0.5 block text-[12.5px] text-ink-tertiary">
                    {t('settings.shoppingCategoryOtherDesc')}
                  </span>
                )}
              </span>
              {enabled && !locked && (
                <>
                  <MoveButton
                    label={`${t('settings.moveUp')}: ${title}`}
                    iconPath={ICON_CHEVRON_UP}
                    disabled={position === 0}
                    onClick={() => handleMove(category, -1)}
                  />
                  <MoveButton
                    label={`${t('settings.moveDown')}: ${title}`}
                    iconPath={ICON_CHEVRON_DOWN}
                    disabled={position === enabledOrder.length - 1}
                    onClick={() => handleMove(category, 1)}
                  />
                </>
              )}
              {!locked && (
                <RowSwitch
                  label={title}
                  isSelected={enabled}
                  onChange={(value) => handleToggle(category, value)}
                />
              )}
            </div>
          )
        })}
      </SettingsCard>
    </SubPageLayout>
  )
}

export default CategoriesPage
