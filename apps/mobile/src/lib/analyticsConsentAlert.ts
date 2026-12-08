import { Alert } from 'react-native'
import type { TFunction } from 'i18next'

interface AnalyticsConsentAlertHandlers {
  onAllow: () => void
  onDecline?: () => void
  /** Whether Android back/outside tap may close the alert. Defaults to false (first-run consent must be answered). */
  cancelable?: boolean
  /** Called when the alert is closed without pressing a button (Android back/outside tap; only possible when `cancelable`). */
  onDismiss?: () => void
}

export const showAnalyticsConsentAlert = (
  t: TFunction,
  { onAllow, onDecline, onDismiss, cancelable = false }: AnalyticsConsentAlertHandlers,
) => {
  Alert.alert(
    t('analyticsConsent.title'),
    t('analyticsConsent.message'),
    [
      { text: t('analyticsConsent.notNow'), style: 'cancel', onPress: onDecline },
      { text: t('analyticsConsent.allow'), onPress: onAllow },
    ],
    { cancelable, onDismiss },
  )
}
