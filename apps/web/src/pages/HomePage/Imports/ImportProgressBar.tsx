interface ImportProgressBarProps {
  /** 0..1, or null while the server has not reported steps (shows a pulsing sliver). */
  value: number | null
  label: string
}

const ImportProgressBar = ({ value, label }: ImportProgressBarProps) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={value === null ? undefined : Math.round(value * 100)}
    className="h-1 overflow-hidden rounded-full bg-control"
  >
    <div
      className={`h-full rounded-full bg-action transition-[width] duration-300 motion-reduce:transition-none ${
        value === null ? 'w-1/3 animate-pulse motion-reduce:animate-none' : ''
      }`}
      style={value === null ? undefined : { width: `${value * 100}%` }}
    />
  </div>
)

export default ImportProgressBar
