import type { ReactNode } from 'react'

interface IngredientLineTextProps {
  struck: boolean
  children: ReactNode
}

/** Inline text with a strike-through drawn left to right; the gradient follows wrapped lines. */
const IngredientLineText = ({ struck, children }: IngredientLineTextProps) => (
  <span
    className={`bg-linear-to-r from-current to-current bg-no-repeat bg-position-[0_55%] transition-[background-size,color] duration-300 ease-out motion-reduce:transition-none ${
      struck ? 'bg-size-[100%_1.5px] text-success-ink' : 'bg-size-[0%_1.5px]'
    }`}
  >
    {children}
  </span>
)

export default IngredientLineText
