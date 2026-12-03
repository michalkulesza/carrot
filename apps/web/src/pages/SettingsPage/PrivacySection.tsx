import { useTranslation } from 'react-i18next'
import { Switch } from '@heroui/react'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'

const PrivacySection = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
        {t('settings.privacy')}
      </h2>
      <div className="rounded-xl border border-line bg-surface-raised p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">
              {t('settings.shareUsageData')}
            </p>
            <p className="text-xs text-ink-tertiary">
              {t('settings.shareUsageDataDesc')}
            </p>
          </div>
          <Switch
            size="sm"
            aria-label={t('settings.shareUsageData')}
            isSelected={consent === true}
            isDisabled={!isLoaded}
            onChange={setConsent}
          >
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch>
        </div>
      </div>
    </section>
  )
}

export default PrivacySection
