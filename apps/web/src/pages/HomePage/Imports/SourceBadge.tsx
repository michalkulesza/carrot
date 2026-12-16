import type { ImportJob } from '@carrot/shared/types'
import { importBadgeLabel, importSourceKind } from '../helpers'

const TONES = {
  instagram: 'bg-platform-instagram-bg text-platform-instagram-fg',
  tiktok: 'bg-platform-tiktok-bg text-platform-tiktok-fg',
  youtube: 'bg-platform-youtube-bg text-platform-youtube-fg',
  web: 'bg-aisle-dairy-bg text-aisle-dairy-fg',
  text: 'bg-aisle-dairy-bg text-aisle-dairy-fg',
  image: 'bg-aisle-dairy-bg text-aisle-dairy-fg',
} as const

interface SourceBadgeProps {
  job: ImportJob
}

const SourceBadge = ({ job }: SourceBadgeProps) => (
  <span
    aria-hidden="true"
    className={`flex size-8.5 shrink-0 items-center justify-center rounded-field text-xs font-extrabold ${TONES[importSourceKind(job)]}`}
  >
    {importBadgeLabel(job)}
  </span>
)

export default SourceBadge
