import type { ReactNode } from 'react'

interface ControlRowProps {
  label: string
  children: ReactNode
}

const ControlRow = ({ label, children }: ControlRowProps) => (
  <div className="flex items-center justify-between gap-2 px-2 py-1.5">
    <span className="text-sm font-semibold text-ink">{label}</span>
    {children}
  </div>
)

export default ControlRow
