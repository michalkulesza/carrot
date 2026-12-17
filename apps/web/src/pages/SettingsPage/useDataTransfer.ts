import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { exportRecipes, importRecipes } from '../../api/client'
import { MAX_CSV_BYTES, validateCsvFile } from '../../utils/uploadValidation'

/** CSV export and import with their busy, result and error state. */
export const useDataTransfer = (onImported: () => void) => {
  const { t } = useTranslation()
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)

  const handleExport = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    setExporting(true)
    setError(null)
    try {
      await exportRecipes()
    } catch (err) {
      setError(errorMessage(err, t, 'settings.exportFailed'))
    } finally {
      busyRef.current = false
      setExporting(false)
    }
  }, [t])

  const handleChooseFile = useCallback(() => {
    fileRef.current?.click()
  }, [])

  const handleFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file || busyRef.current) return

      const rejection = validateCsvFile(file)
      if (rejection) {
        setImportResult(null)
        setError(
          rejection === 'type'
            ? t('settings.csvInvalidType')
            : t('settings.csvTooLarge', { max: MAX_CSV_BYTES / (1024 * 1024) })
        )
        e.target.value = ''

        return
      }

      busyRef.current = true
      setImporting(true)
      setImportResult(null)
      setError(null)
      try {
        const { imported } = await importRecipes(file)
        setImportResult(t('settings.importedRecipes', { count: imported }))
        onImported()
      } catch (err) {
        setError(errorMessage(err, t, 'settings.importFailed'))
      } finally {
        busyRef.current = false
        setImporting(false)
        if (fileRef.current) fileRef.current.value = ''
      }
    },
    [t, onImported]
  )

  return {
    exporting,
    importing,
    importResult,
    error,
    fileRef,
    handleExport,
    handleChooseFile,
    handleFileChange,
  }
}
