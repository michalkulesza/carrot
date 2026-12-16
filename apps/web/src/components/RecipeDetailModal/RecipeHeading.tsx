import type { ReactNode } from 'react'
import { ModalHeading } from '@heroui/react'

interface RecipeHeadingProps {
  className?: string
  children: ReactNode
}

// HeroUI's heading adds its own size, weight and colour; inherit instead so the title keeps the
// look of the wrapper around it (same approach as ModalTitle).
const INHERIT_LOOK =
  '[font-size:inherit] [font-weight:inherit] [color:inherit] [vertical-align:baseline]'

/**
 * The recipe dialog's one title heading. `ModalHeading` names the surrounding `ModalDialog`
 * through `aria-labelledby`. `ModalTitle` renders an h3, which would sit below the section
 * headings, so this passes `level={1}`. Put size and weight on a wrapping element.
 */
const RecipeHeading = ({ className = '', children }: RecipeHeadingProps) => (
  <ModalHeading level={1} className={`${INHERIT_LOOK} ${className}`.trim()}>
    {children}
  </ModalHeading>
)

export default RecipeHeading
