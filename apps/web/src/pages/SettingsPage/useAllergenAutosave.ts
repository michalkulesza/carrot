import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'

const AUTO_SAVE_DELAY_MS = 500

/** Local selection that autosaves shortly after the last toggle and re-syncs when the saved list changes. */
export const useAllergenAutosave = (
  allergens: string[],
  onSave: (data: string[]) => Promise<void>
) => {
  const { t } = useTranslation()
  const [predefined, setPredefined] = useState<string[]>(allergens ?? [])
  const [editRevision, setEditRevision] = useState(0)
  const onSaveRef = useRef(onSave)
  const translateRef = useRef(t)

  useEffect(() => {
    onSaveRef.current = onSave
    translateRef.current = t
  }, [onSave, t])

  useEffect(() => {
    if (editRevision !== 0) return
    setPredefined((current) =>
      current.length === allergens.length &&
      current.every((key, index) => key === allergens[index])
        ? current
        : allergens
    )
  }, [allergens, editRevision])

  const toggle = useCallback((key: string) => {
    setPredefined((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
    setEditRevision((revision) => revision + 1)
  }, [])

  useEffect(() => {
    if (editRevision === 0) return

    let active = true
    const timeoutId = setTimeout(() => {
      const save = onSaveRef.current

      save(predefined)
        .then(() => {
          if (active)
            toast.success(translateRef.current('settings.allergensSaved'), {
              timeout: 2000,
            })
        })
        .catch((error) => {
          if (active)
            toast.danger(
              error instanceof Error
                ? error.message
                : translateRef.current('settings.failedToSave'),
              { timeout: 3000 }
            )
        })
    }, AUTO_SAVE_DELAY_MS)

    return () => {
      active = false
      clearTimeout(timeoutId)
    }
  }, [editRevision, predefined])

  return { predefined, toggle }
}
