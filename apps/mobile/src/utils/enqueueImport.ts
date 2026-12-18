import type { QueryClient } from '@tanstack/react-query'
import type { ApiClient } from '@carrot/shared/api/client'
import type { AuthUser, CapturedHtmlPayload, ImportEntryPoint, ImportJob } from '@carrot/shared/types'
import { applyEnqueuedJob, buildOptimisticImportJob, buildOptimisticJobId } from '@carrot/shared/utils/optimisticImportJob'
import { createUuid } from './uuid'

const queryKey = ['importJobs']

export const enqueueImport = async (
  api: ApiClient,
  qc: QueryClient,
  kind: 'url' | 'text' | 'image',
  input: Record<string, string>,
  author?: AuthUser | null,
  entryPoint: ImportEntryPoint = 'app',
  idempotencyKey: string = createUuid(),
  capturedPage?: CapturedHtmlPayload,
): Promise<ImportJob> => {
  const placeholderId = buildOptimisticJobId(idempotencyKey)
  const placeholder = buildOptimisticImportJob({
    id: placeholderId,
    kind,
    sourceUrl: kind === 'url' ? input.url ?? null : null,
    userId: author?.id ?? '',
    userName: author?.nickname ?? null,
  })

  // The share extension has usually sent its shares already, so a placeholder would show an old import as a new one.
  if (entryPoint !== 'share_extension') {
    qc.setQueryData<ImportJob[]>(queryKey, (jobs = []) => [...jobs, placeholder])
  }

  let job: ImportJob
  try {
    job = await api.enqueueImportJob({
      kind,
      input,
      idempotency_key: idempotencyKey,
      entry_point: entryPoint,
      captured_page: capturedPage,
    })
  } catch (error) {
    qc.setQueryData<ImportJob[]>(queryKey, (jobs = []) => jobs.filter((item) => item.id !== placeholderId))
    throw error
  }

  qc.setQueryData<ImportJob[]>(queryKey, (jobs = []) => applyEnqueuedJob(jobs, placeholderId, job))

  return job
}
