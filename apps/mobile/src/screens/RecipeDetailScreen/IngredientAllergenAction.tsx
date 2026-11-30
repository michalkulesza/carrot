import { memo } from 'react'
import type { ReactNode } from 'react'
import AllergenBadge from './AllergenBadge'

interface IngredientAllergenActionProps {
  swappable: boolean
  checking: boolean
  swapChip: ReactNode
  checkingLabel: string
}

const IngredientAllergenAction = ({ swappable, checking, swapChip, checkingLabel }: IngredientAllergenActionProps) => {
  if (checking) return <AllergenBadge accessibilityLabel={checkingLabel} checking />
  if (swappable) return swapChip

  return null
}

export default memo(IngredientAllergenAction)
