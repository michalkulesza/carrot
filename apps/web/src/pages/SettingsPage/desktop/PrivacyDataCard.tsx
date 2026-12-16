import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import type { ChangeEvent, RefObject } from 'react'
import { useAnnounce } from '../../../hooks/useAnnounce'
import { ICON_CHART, ICON_DOWNLOAD, ICON_UPLOAD } from './icons'
import RowButton from './RowButton'
import RowSwitch from './RowSwitch'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SettingsSection from './SettingsSection'

interface PrivacyDataCardProps {
  exporting: boolean
  importing: boolean
  importResult: string | null
  error: string | null
  fileRef: RefObject<HTMLInputElement | null>
  onExport: () => void
  onChooseFile: () => void
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void
}

const PrivacyDataCard = ({
  exporting,
  importing,
  importResult,
  error,
  fileRef,
  onExport,
  onChooseFile,
  onFileChange,
}: PrivacyDataCardProps) => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()
  const announce = useAnnounce()

  // The result replaces the row's description, which is not a live region.
  useEffect(() => {
    if (importResult) announce(importResult)
  }, [importResult, announce])

  return (
    <SettingsSection id="privacy" label={t('settingsPage.privacyData')}>
      <SettingsCard>
        <SettingsRow
          iconPath={ICON_CHART}
          title={t('settings.shareUsageData')}
          sub={t('settings.shareUsageDataDesc')}
          trailing={
            <RowSwitch
              label={t('settings.shareUsageData')}
              isSelected={consent === true}
              isDisabled={!isLoaded}
              onChange={setConsent}
            />
          }
        />
        <SettingsRow
          iconPath={ICON_DOWNLOAD}
          title={t('settings.exportRecipes')}
          sub={t('settings.exportDesc')}
          trailing={
            <RowButton onClick={onExport} disabled={exporting}>
              {exporting ? t('settings.exporting') : t('settings.exportCSV')}
            </RowButton>
          }
        />
        <SettingsRow
          iconPath={ICON_UPLOAD}
          title={t('settings.importRecipes')}
          sub={
            importResult ? (
              <span className="font-semibold text-success-ink">
                {importResult}
              </span>
            ) : (
              t('settings.importDesc')
            )
          }
          trailing={
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={onFileChange}
              />
              <RowButton onClick={onChooseFile} disabled={importing}>
                {importing
                  ? t('settings.importing')
                  : t('settingsPage.chooseFile')}
              </RowButton>
            </>
          }
        />
        {error && (
          <p
            className="bg-danger-tint px-4.5 py-3 text-sm text-danger-ink"
            role="alert"
          >
            {error}
          </p>
        )}
      </SettingsCard>
    </SettingsSection>
  )
}

export default PrivacyDataCard
