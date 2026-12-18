import { Platform } from 'react-native'
import type { ImportJob } from '@carrot/shared/types'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'

/** Whether sharing the page from Safari can rescue this import: only iPhones have the share extension, and only the
 *  person who started the import can replace it. */
export const canShareFromSafari = (job: ImportJob, userId: string | undefined): boolean =>
  Platform.OS === 'ios' &&
  job.status === 'failed' &&
  job.failure_code === 'source_blocked' &&
  job.created_by_user_id === userId &&
  safeHttpUrl(job.source_url) !== null
