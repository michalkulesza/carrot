interface ImportFoundChipProps {
  found: boolean
  label: string
  missingLabel: string
}

const ImportFoundChip = ({
  found,
  label,
  missingLabel,
}: ImportFoundChipProps) => (
  <span
    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-extrabold transition-all duration-200 ${
      found
        ? 'bg-success-tint text-success-ink'
        : 'bg-control text-ink-tertiary'
    }`}
  >
    {found ? '✓' : '·'} {found ? label : missingLabel}
  </span>
)

export default ImportFoundChip
