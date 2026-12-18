import { useEffect, useRef, useState } from 'react'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import type { ImportJob } from '@carrot/shared/types'
import { useIsAppActive } from '../../../hooks/useIsAppActive'
import { useIsOverlayOpen } from '../../../lib/openOverlays'
import { readPromptedImportIds, savePromptedImportIds } from '../../../storage/promptedImports'

// Lets a closing sheet, screen or app switch settle first; anything that opens meanwhile cancels the wait.
const SETTLE_MS = 600

/** Presents the newest blocked import once. The others in the list count as announced too, so sheets never queue up. */
export const useAutoPresent = (blockedJobs: ImportJob[], isFocused: boolean, present: (job: ImportJob) => void) => {
  const isAppActive = useIsAppActive()
  const isOverlayOpen = useIsOverlayOpen()
  const { isUnanswered: isAiConsentUnanswered } = useAiConsent()
  const { isLoaded: isAnalyticsConsentLoaded, consent: analyticsConsent } = useAnalyticsConsent()
  const [isStorageRead, setIsStorageRead] = useState(false)
  const promptedIdsRef = useRef<string[]>([])

  const isQuestionPending = isAiConsentUnanswered || (isAnalyticsConsentLoaded && analyticsConsent === null)
  const canPresent = isStorageRead && isFocused && isAppActive && !isOverlayOpen && !isQuestionPending

  useEffect(() => {
    let isCurrent = true
    void readPromptedImportIds().then((ids) => {
      if (!isCurrent) return

      promptedIdsRef.current = ids
      setIsStorageRead(true)
    })

    return () => {
      isCurrent = false
    }
  }, [])

  useEffect(() => {
    if (!canPresent) return

    const newJobs = blockedJobs.filter((job) => !promptedIdsRef.current.includes(job.id))
    const newestJob = newJobs.at(-1)
    if (!newestJob) return

    const timer = setTimeout(() => {
      promptedIdsRef.current = [...promptedIdsRef.current, ...newJobs.map((job) => job.id)]
      void savePromptedImportIds(promptedIdsRef.current)
      present(newestJob)
    }, SETTLE_MS)

    return () => clearTimeout(timer)
  }, [blockedJobs, canPresent, present])
}
