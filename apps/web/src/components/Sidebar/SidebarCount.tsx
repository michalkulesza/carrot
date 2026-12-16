interface SidebarCountProps {
  count: number | null
  loading: boolean
  className?: string
}

const SidebarCount = ({
  count,
  loading,
  className = '',
}: SidebarCountProps) => {
  if (loading) {
    return (
      <span
        aria-hidden="true"
        className="ml-auto h-3 w-5 animate-pulse rounded bg-sidebar-hover motion-reduce:animate-none"
      />
    )
  }
  if (count === null) return null

  return (
    <span className={`ml-auto text-xs font-semibold tabular-nums ${className}`}>
      {count}
    </span>
  )
}

export default SidebarCount
