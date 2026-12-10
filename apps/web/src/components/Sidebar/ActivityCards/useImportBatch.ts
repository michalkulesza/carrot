import { useState } from 'react'
import type { ImportJob } from '@carrot/shared/types'

/**
 * Tracks the current batch of imports so the card can say "1 of 3": jobs that
 * left the list (saved) or failed count as done, reading / waiting ones do not.
 */
export const useImportBatch = (jobs: ImportJob[]) => {
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set())

  // Adjusting state during render: the batch resets once the list empties.
  if (jobs.length === 0 && seen.size > 0) setSeen(new Set())
  else if (jobs.some((job) => !seen.has(job.id)))
    setSeen(new Set([...seen, ...jobs.map((job) => job.id)]))

  const inProgress = jobs.filter((job) => job.status !== 'failed').length
  const total = Math.max(seen.size, jobs.length)

  return { total, done: total - inProgress }
}
