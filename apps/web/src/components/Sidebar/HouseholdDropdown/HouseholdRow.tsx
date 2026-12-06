import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Loader } from 'react-feather'
import type { HouseholdOut } from '@carrot/shared/types'
import Avatar from '../../Avatar'
import { ITEM_CLASS } from './helpers'

interface HouseholdRowProps {
  household: HouseholdOut
  isActive: boolean
  isSwitching: boolean
  isBlocked: boolean
  onSelect: (id: string) => void
}

const HouseholdRow = ({
  household,
  isActive,
  isSwitching,
  isBlocked,
  onSelect,
}: HouseholdRowProps) => {
  const { t } = useTranslation()
  const { id, name, color, member_count, recipe_count } = household

  const recipes = t('households.recipeCount', { count: recipe_count })
  const members = t('households.memberCount', { count: member_count })
  const meta =
    member_count <= 1
      ? t('households.justYou', { recipes })
      : t('households.membersAndRecipes', { members, recipes })

  const handleClick = useCallback(() => onSelect(id), [onSelect, id])

  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={isActive}
      aria-disabled={isBlocked}
      onClick={handleClick}
      className={ITEM_CLASS}
    >
      <Avatar name={name} color={color} size="md" shape="square" decorative />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-bold">{name}</span>
        <span className="truncate text-xs text-ink-secondary">{meta}</span>
      </span>
      {isSwitching && (
        <Loader
          size={16}
          aria-hidden="true"
          className="shrink-0 animate-spin text-ink-secondary motion-reduce:animate-none"
        />
      )}
      {isActive && !isSwitching && (
        <Check
          size={16}
          aria-hidden="true"
          className="shrink-0 text-action-ink"
        />
      )}
    </button>
  )
}

export default memo(HouseholdRow)
