import { Alert } from 'react-native'
import type { TFunction } from 'i18next'
import { errorMessage } from '@carrot/shared/api/errorMessage'
import { handleAiConsentError } from '../../lib/aiConsentScreen'

// Several imports can fail at once (e.g. all over the limit), and one alert is enough to explain it.
let isAlertOpen = false

const handleAlertClosed = () => {
  isAlertOpen = false
}

/** Tells the user why a failed import could not be started again. */
export const showImportStartError = (error: unknown, t: TFunction): void => {
  if (handleAiConsentError(error) || isAlertOpen) return

  isAlertOpen = true
  Alert.alert(
    t('common.somethingWentWrong'),
    errorMessage(error, t, 'importJobs.enqueueFailed'),
    [{ text: t('common.ok'), onPress: handleAlertClosed }],
    { onDismiss: handleAlertClosed },
  )
}
