import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import {
  DEFAULT_SHOPPING_CATEGORIES,
  SHOPPING_CATEGORIES,
  type ShoppingCategory,
} from '@carrot/shared/types'
import { AISLE_STYLES } from '../../ShoppingListPage/aisles'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import ControlSkeleton from '../ControlSkeleton'
import LoadingAnnouncement from '../LoadingAnnouncement'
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
  /** Identifies the button so focus can follow it when the row moves. */
  moveId: string
  onClick: () => void
}

// aria-disabled, not disabled: the button the user just pressed reaches the end of the list and
// must keep focus there.
const MoveButton = ({
  label,
  iconPath,
  disabled,
  moveId,
  onClick,
}: MoveButtonProps) => (
  <button
    type="button"
    aria-label={label}
    aria-disabled={disabled || undefined}
    data-move-id={moveId}
    onClick={disabled ? undefined : onClick}
    className="flex size-8 cursor-pointer items-center justify-center rounded-field text-ink-secondary transition-colors not-aria-disabled:hover:bg-control not-aria-disabled:hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action aria-disabled:cursor-default aria-disabled:opacity-30 motion-reduce:transition-none"
  >
    <ContextMenuIcon path={iconPath} size={16} />
  </button>
)

const CategoriesPage = () => {
  const { t } = useTranslation()
  const { preferences, update, isLoading } = usePreferences()
  const { mutate: updatePreferences } = update
  const focusAfterMoveRef = useRef<string | null>(null)
  const categories = useMemo(
    () => preferences?.shopping_categories ?? DEFAULT_SHOPPING_CATEGORIES,
    [preferences?.shopping_categories]
  )
  const enabledOrder: ShoppingCategory[] = categories.filter(
    (category) => category !== 'other'
  )
  const displayed = toDisplayOrder(categories)

  // Reordering moves the row in the DOM, which can drop focus: put it back on the same button.
  useEffect(() => {
    const moveId = focusAfterMoveRef.current
    if (!moveId) return

    focusAfterMoveRef.current = null
    document.querySelector<HTMLElement>(`[data-move-id="${moveId}"]`)?.focus()
  }, [categories])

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
      focusAfterMoveRef.current = `${category}:${delta}`
      updatePreferences({ shopping_categories: [...reordered, 'other'] })
    },
    [enabledOrder, updatePreferences]
  )

  return (
    <SubPageLayout title={t('settings.shoppingCategories')}>
      {isLoading && <LoadingAnnouncement />}
      <p className="text-meta text-ink-secondary">
        {t('settingsPage.categories.intro')}
      </p>
      <SettingsCard as="ul">
        {displayed.map((category) => {
          const locked = category === 'other'
          // Which aisles are on and in what order is unknown until the preferences load.
          if (isLoading && !locked)
            return (
              <li
                key={category}
                aria-hidden="true"
                className="flex items-center gap-3 px-4.5 py-3.5"
              >
                <Skeleton className="size-3 shrink-0 rounded-full" />
                <span className="min-w-0 flex-1">
                  <SkeletonText
                    className="text-sm font-semibold"
                    width="w-28"
                  />
                </span>
                <Skeleton className="h-8 w-19 shrink-0 rounded-field" />
                <ControlSkeleton kind="switch" />
              </li>
            )

          const enabled = categories.includes(category)
          const position = enabledOrder.indexOf(category)
          const title = t(`shoppingList.categories.${category}`)

          return (
            <li
              key={category}
              className="flex items-center gap-3 px-4.5 py-3.5"
            >
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: AISLE_STYLES[category].dot }}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">
                  {title}
                </span>
                {locked && (
                  <span className="mt-0.5 block text-xs text-ink-tertiary">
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
                    moveId={`${category}:-1`}
                    onClick={() => handleMove(category, -1)}
                  />
                  <MoveButton
                    label={`${t('settings.moveDown')}: ${title}`}
                    iconPath={ICON_CHEVRON_DOWN}
                    disabled={position === enabledOrder.length - 1}
                    moveId={`${category}:1`}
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
            </li>
          )
        })}
      </SettingsCard>
    </SubPageLayout>
  )
}

export default CategoriesPage
