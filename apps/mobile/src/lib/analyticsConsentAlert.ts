import { Alert } from 'react-native'
import type { TFunction } from 'i18next'

interface AnalyticsConsentAlertHandlers {
  onAllow: () => void
  onDecline?: () => void
  /** Called when the alert is closed without pressing a button (Android back/outside tap). */
  onDismiss?: () => void
}

export const showAnalyticsConsentAlert = (
  t: TFunction,
  { onAllow, onDecline, onDismiss }: AnalyticsConsentAlertHandlers,
) => {
  Alert.alert(
    t('analyticsConsent.title'),
    t('analyticsConsent.message'),
    [
      { text: t('analyticsConsent.notNow'), style: 'cancel', onPress: onDecline },
      { text: t('analyticsConsent.allow'), onPress: onAllow },
    ],
    { cancelable: true, onDismiss },
  )
}
