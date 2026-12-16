import { useEffect, type ChangeEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { useAnnounce } from '../../hooks/useAnnounce'

interface DataSectionProps {
  exporting: boolean
  importing: boolean
  importResult: string | null
  fileRef: RefObject<HTMLInputElement | null>
  onExport: () => void
  onChooseFile: () => void
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void
}

const DataSection = ({
  exporting,
  importing,
  importResult,
  fileRef,
  onExport,
  onChooseFile,
  onFileChange,
}: DataSectionProps) => {
  const { t } = useTranslation()
  const announce = useAnnounce()

  useEffect(() => {
    if (importResult) announce(importResult)
  }, [importResult, announce])

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
        {t('settings.data')}
      </h2>

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface-raised p-4">
        <p className="text-sm font-medium">{t('settings.exportRecipes')}</p>
        <p className="text-xs text-ink-tertiary">{t('settings.exportDesc')}</p>
        <Button
          size="sm"
          variant="secondary"
          onPress={onExport}
          isPending={exporting}
          className="self-start"
        >
          {exporting ? t('settings.exporting') : t('settings.exportCSV')}
        </Button>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface-raised p-4">
        <p className="text-sm font-medium">{t('settings.importRecipes')}</p>
        <p className="text-xs text-ink-tertiary">{t('settings.importDesc')}</p>
        <input
          ref={fileRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={onFileChange}
        />
        <Button
          size="sm"
          variant="secondary"
          onPress={onChooseFile}
          isPending={importing}
          className="self-start"
        >
          {importing ? t('settings.importing') : t('settings.chooseCSV')}
        </Button>
        {importResult && (
          <p className="text-xs font-medium text-success-ink">{importResult}</p>
        )}
      </div>
    </section>
  )
}

export default DataSection
