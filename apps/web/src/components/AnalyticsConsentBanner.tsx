import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'

const AnalyticsConsentBanner = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()

  const handleAllow = useCallback(() => setConsent(true), [setConsent])
  const handleDecline = useCallback(() => setConsent(false), [setConsent])

  if (!isLoaded || consent !== null) return null

  return (
    <section
      aria-labelledby="analytics-consent-title"
      className="fixed inset-x-4 bottom-20 z-banner mx-auto flex max-w-md flex-col gap-3 rounded-xl border border-line bg-surface-raised p-4 shadow-lg md:bottom-4 md:left-auto md:right-4 md:mx-0"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="analytics-consent-title"
          className="text-sm font-semibold text-ink"
        >
          {t('analyticsConsent.title')}
        </h2>
        <p className="text-xs leading-snug text-ink-secondary">
          {t('analyticsConsent.message')}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onPress={handleDecline}>
          {t('analyticsConsent.notNow')}
        </Button>
        <Button size="sm" onPress={handleAllow}>
          {t('analyticsConsent.allow')}
        </Button>
      </div>
    </section>
  )
}

export default AnalyticsConsentBanner
