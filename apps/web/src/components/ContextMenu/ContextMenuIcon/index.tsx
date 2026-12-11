interface ContextMenuIconProps {
  path: string
  size?: number
  strokeWidth?: number
  className?: string
}

const ContextMenuIcon = ({
  path,
  size = 17,
  strokeWidth = 2,
  className = '',
}: ContextMenuIconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path d={path} />
  </svg>
)

export default ContextMenuIcon
