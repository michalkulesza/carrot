interface SparkleIconProps {
  className?: string
}

const SparkleIcon = ({ className }: SparkleIconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 5.5l1.8 4.7L18.5 12l-4.7 1.8L12 18.5l-1.8-4.7L5.5 12l4.7-1.8z" />
  </svg>
)

export default SparkleIcon
