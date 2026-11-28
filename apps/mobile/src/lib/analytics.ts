import { Platform } from 'react-native'
import Constants from 'expo-constants'
import { Mixpanel } from 'mixpanel-react-native'
import { registerAnalyticsAdapter, type AnalyticsAdapter } from '@carrot/shared/analytics'

const MIXPANEL_EU_SERVER_URL = 'https://api-eu.mixpanel.com'

export const initAnalytics = () => {
  const token = process.env.EXPO_PUBLIC_MIXPANEL_TOKEN
  if (!token) return

  const mixpanel = new Mixpanel(token, false)
  const superProperties = {
    platform: Platform.OS,
    app_version: Constants.expoConfig?.version ?? 'unknown',
  }
  const ready = mixpanel.init(true, superProperties, MIXPANEL_EU_SERVER_URL)

  const whenReady = (action: () => void) => {
    void ready.then(action).catch(() => {})
  }

  const adapter: AnalyticsAdapter = {
    track: (event, props) => whenReady(() => mixpanel.track(event, props)),
    identify: (userId) => whenReady(() => void mixpanel.identify(userId)),
    reset: () => whenReady(() => mixpanel.reset()),
    setConsent: (granted) =>
      whenReady(() => (granted ? mixpanel.optInTracking() : mixpanel.optOutTracking())),
    setProfile: (props) => whenReady(() => mixpanel.getPeople().set(props)),
  }

  registerAnalyticsAdapter(adapter)
}
