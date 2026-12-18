import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'

const AUTO_SAVE_DELAY_MS = 500

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((key, index) => key === b[index])

/**
 * Local selection that autosaves shortly after the last toggle and re-syncs when the saved list changes.
 * One save is in flight at a time (the latest selection wins), and a pending edit is flushed on unmount.
 */
export const useAllergenAutosave = (
  allergens: string[],
  onSave: (data: string[]) => Promise<void>,
  /** Toast shown after a save; defaults to the generic "saved" message. */
  successMessage?: string
) => {
  const { t } = useTranslation()
  const [predefined, setPredefined] = useState<string[]>(allergens ?? [])
  const onSaveRef = useRef(onSave)
  const translateRef = useRef(t)
  const successMessageRef = useRef(successMessage)
  // Last list the server gave us: what a failed save falls back to.
  const serverRef = useRef<string[]>(allergens ?? [])
  // Latest local selection, readable synchronously so rapid toggles never act on stale state.
  const latestRef = useRef<string[]>(allergens ?? [])
  // Last value handed to onSave; the selection is dirty while it differs from latestRef.
  const savedRef = useRef<string[]>(allergens ?? [])
  const inFlightRef = useRef(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const runSaveRef = useRef<() => void>(() => {})

  useEffect(() => {
    onSaveRef.current = onSave
    translateRef.current = t
    successMessageRef.current = successMessage
  }, [onSave, t, successMessage])

  const isDirty = () => !sameList(latestRef.current, savedRef.current)

  const runSave = useCallback(() => {
    if (inFlightRef.current || !isDirty()) return

    const value = latestRef.current
    inFlightRef.current = true
    savedRef.current = value

    onSaveRef
      .current(value)
      .then(() => {
        toast.success(
          successMessageRef.current ??
            translateRef.current('settings.allergensSaved'),
          { timeout: 2000 }
        )
      })
      .catch((error) => {
        // Nothing newer is waiting: show what is really saved, not the choice that failed.
        if (latestRef.current === value && timeoutRef.current === null) {
          latestRef.current = serverRef.current
          savedRef.current = serverRef.current
          setPredefined(serverRef.current)
        }
        toast.danger(
          error instanceof Error
            ? error.message
            : translateRef.current('settings.failedToSave'),
          { timeout: 3000 }
        )
      })
      .finally(() => {
        inFlightRef.current = false
        // Edits made while saving are sent now, so only the newest value is ever pending.
        if (isDirty() && timeoutRef.current === null) runSaveRef.current()
      })
  }, [])

  useEffect(() => {
    runSaveRef.current = runSave
  }, [runSave])

  useEffect(() => {
    serverRef.current = allergens
  }, [allergens])

  // Adopt the server value whenever nothing local is pending or in flight.
  useEffect(() => {
    if (isDirty() || inFlightRef.current || timeoutRef.current !== null) return
    latestRef.current = allergens
    savedRef.current = allergens
    setPredefined((current) =>
      sameList(current, allergens) ? current : allergens
    )
  }, [allergens])

  const toggle = useCallback(
    (key: string) => {
      const prev = latestRef.current
      const next = prev.includes(key)
        ? prev.filter((k) => k !== key)
        : [...prev, key]
      latestRef.current = next
      setPredefined(next)

      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current)
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null
        runSave()
      }, AUTO_SAVE_DELAY_MS)
    },
    [runSave]
  )

  // Leaving the page within the debounce window must not lose the edit.
  useEffect(
    () => () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
      runSave()
    },
    [runSave]
  )

  return { predefined, toggle }
}
