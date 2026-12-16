import { useMemo } from 'react'
import { getInitials } from '@carrot/shared/utils/initials'

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'
type AvatarShape = 'circle' | 'square'

interface AvatarProps {
  name: string
  label?: string
  color?: string
  colorClassName?: string
  size?: AvatarSize
  shape?: AvatarShape
  className?: string
  title?: string
  decorative?: boolean
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-5 w-5 text-[8px] font-extrabold',
  sm: 'h-6 w-6 text-[10px] font-bold',
  md: 'h-7 w-7 text-[11px] font-bold',
  lg: 'h-[34px] w-[34px] text-xs font-extrabold',
}

const SHAPE_CLASSES: Record<AvatarShape, string> = {
  circle: 'rounded-full',
  square: 'rounded-[10px]',
}

const FALLBACK_COLOR_CLASS = 'bg-control-hover text-ink-secondary'

const Avatar = ({
  name,
  label,
  color,
  colorClassName,
  size = 'md',
  shape = 'circle',
  className = '',
  title = name,
  decorative = false,
}: AvatarProps) => {
  // colorClassName supplies both background and text classes; the inline color path keeps white text.
  const colorClasses =
    colorClassName ?? (color ? 'text-white' : FALLBACK_COLOR_CLASS)
  const style = useMemo(
    () => (color ? { backgroundColor: color } : undefined),
    [color]
  )
  const accessibilityProps = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img', 'aria-label': name }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${SIZE_CLASSES[size]} ${SHAPE_CLASSES[shape]} ${colorClasses} ${className}`}
      style={style}
      title={title}
      {...accessibilityProps}
    >
      {label ?? getInitials(name)}
    </span>
  )
}

export default Avatar
