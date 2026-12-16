import type { ReactNode } from 'react'
import { ModalHeading } from '@heroui/react'

interface ModalTitleProps {
  className?: string
  children: ReactNode
}

// HeroUI's heading adds `text-base font-medium text-foreground`. Existing dialog titles were
// plain text inside ModalHeader, so inherit instead and the look stays as it was. Set size,
// weight and colour on a wrapping element; `className` is for layout (`truncate`, `min-w-0`).
const INHERIT_LOOK =
  '[font-size:inherit] [font-weight:inherit] [color:inherit] [vertical-align:baseline]'

/**
 * Names the surrounding `ModalDialog`. HeroUI's `ModalHeader` is a plain div, so only a
 * `ModalHeading` (a React Aria `Heading` with `slot="title"`) gives the dialog its
 * `aria-labelledby`. Render it inside `ModalDialog`, usually within `ModalHeader`.
 *
 * Usage: `<ModalHeader><ModalTitle>{t('settings.timers')}</ModalTitle></ModalHeader>`
 */
const ModalTitle = ({ className = '', children }: ModalTitleProps) => (
  <ModalHeading className={`${INHERIT_LOOK} ${className}`.trim()}>
    {children}
  </ModalHeading>
)

export default ModalTitle
