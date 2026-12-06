import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { useHousehold } from '../context/HouseholdContext'
import Avatar from './Avatar'

interface HouseholdAvatar {
  id: string
  name: string
  label?: string
  color?: string
  tooltip: string
}

interface HouseholdAvatarIndicatorsProps {
  recipe: RecipeOut
  size?: 'sm' | 'md'
  className?: string
}

const HouseholdAvatarIndicators = ({
  recipe,
  size = 'md',
  className = '',
}: HouseholdAvatarIndicatorsProps) => {
  const { t } = useTranslation()
  const { households } = useHousehold()

  const avatars = useMemo<HouseholdAvatar[]>(
    () =>
      recipe.household_ids
        .map((id) => households.find((household) => household.id === id))
        .filter(
          (household): household is NonNullable<typeof household> => !!household
        )
        .map((household) => ({
          id: household.id,
          name: household.name,
          color: household.color,
          tooltip: household.name,
        })),
    [recipe.household_ids, households]
  )

  if (avatars.length === 0) return null

  return (
    <div
      className={`flex -space-x-1.5 ${className}`}
      role="group"
      aria-label={t('recipes.colHousehold')}
    >
      {avatars.map((avatar) => (
        <Avatar
          key={avatar.id}
          name={avatar.name}
          label={avatar.label}
          color={avatar.color}
          size={size}
          className="border-2 border-surface-raised"
          title={avatar.tooltip}
        />
      ))}
    </div>
  )
}

export default HouseholdAvatarIndicators
