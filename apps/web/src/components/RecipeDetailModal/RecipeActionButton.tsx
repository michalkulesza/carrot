import type { ReactNode } from 'react'
import { Spinner } from '@heroui/react'
import { FOCUS_RING } from '../../utils/focusRing'

interface RecipeActionButtonProps {
  icon: ReactNode
  label: string
  ariaLabel?: string
  pressed?: boolean
  onClick: () => void
  desktop: boolean
  colorClassName?: string
  pending?: boolean
}

const DESKTOP_CLASS_NAME = 'flex items-center gap-1.5'
const MOBILE_CLASS_NAME =
  'flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-xs active:bg-control'

const RecipeActionButton = ({
  icon,
  label,
  ariaLabel,
  pressed,
  onClick,
  desktop,
  colorClassName = 'text-ink-body',
  pending = false,
}: RecipeActionButtonProps) => {
  const layoutClassName = desktop ? DESKTOP_CLASS_NAME : MOBILE_CLASS_NAME
  const labelVisibility = pending ? 'invisible' : ''

  return (
    <button
      type="button"
      onClick={pending ? undefined : onClick}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      aria-disabled={pending || undefined}
      aria-busy={pending}
      className={`${layoutClassName} ${colorClassName} cursor-pointer aria-disabled:cursor-wait ${FOCUS_RING}`}
    >
      <span className="flex">{icon}</span>
      <span className="relative text-center leading-tight">
        <span className={labelVisibility}>{label}</span>
        {pending && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Spinner size="sm" />
          </span>
        )}
      </span>
    </button>
  )
}

export default RecipeActionButton
