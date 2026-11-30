import { AnimatePresence } from 'framer-motion'
import type { AllergenFlag } from '@carrot/shared/types'
import {
  isAllergenActive,
  isAllergenUnchecked,
} from '@carrot/shared/utils/allergenKeys'
import AllergenCheckingSpinner from './AllergenCheckingSpinner'
import AllergenSwapPopover from './AllergenSwapPopover'

interface AllergenPopoverProps {
  flag: AllergenFlag | null | undefined
  activeAllergens: string[]
  recipeId: string
  componentIndex: number
  ingredientIndex: number
  ingredientText: string
  checking: boolean
  onReplace: (substitute: string) => void
  onRestore: () => void
  pill?: boolean
}

const AllergenPopover = ({
  flag,
  checking,
  ...swapProps
}: AllergenPopoverProps) => {
  const showChecking = checking && isAllergenUnchecked(flag)
  const swappableFlag =
    flag && isAllergenActive(flag, swapProps.activeAllergens) ? flag : null

  return (
    <AnimatePresence initial={false}>
      {showChecking ? (
        <AllergenCheckingSpinner key="checking" />
      ) : swappableFlag ? (
        <AllergenSwapPopover key="swap" flag={swappableFlag} {...swapProps} />
      ) : null}
    </AnimatePresence>
  )
}

export default AllergenPopover
