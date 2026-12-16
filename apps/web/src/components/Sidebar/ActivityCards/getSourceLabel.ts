import type { ImportJob } from '@carrot/shared/types'

/** The link's host (without "www."), or the fallback for text / image imports. */
export const getSourceLabel = (job: ImportJob, fallback: string): string => {
  if (job.kind !== 'url' || !job.source_url) return fallback
  try {
    return new URL(job.source_url).hostname.replace(/^www\./, '')
  } catch {
    return fallback
  }
}
