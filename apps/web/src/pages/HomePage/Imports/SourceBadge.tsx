import type { ImportJob } from '@carrot/shared/types'
import { importBadgeLabel, importSourceKind } from '../helpers'

const TONES = {
  instagram: 'bg-platform-instagram-bg text-platform-instagram-fg',
  tiktok: 'bg-platform-tiktok-bg text-platform-tiktok-fg',
  youtube: 'bg-platform-youtube-bg text-platform-youtube-fg',
  web: 'bg-platform-website-bg text-platform-website-fg',
  text: 'bg-platform-website-bg text-platform-website-fg',
  image: 'bg-platform-website-bg text-platform-website-fg',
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
