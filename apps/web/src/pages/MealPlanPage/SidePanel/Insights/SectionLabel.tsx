import type { ReactNode } from 'react'
import { SECTION_LABEL_CLASS } from './insightsStyles'

interface SectionLabelProps {
  children: ReactNode
}

const SectionLabel = ({ children }: SectionLabelProps) => (
  <h3 className={SECTION_LABEL_CLASS}>{children}</h3>
)

export default SectionLabel
