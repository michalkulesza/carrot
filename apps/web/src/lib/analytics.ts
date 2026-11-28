import mixpanel from 'mixpanel-browser'
import {
  registerAnalyticsAdapter,
  type AnalyticsAdapter,
} from '@carrot/shared/analytics'

const MIXPANEL_EU_API_HOST = 'https://api-eu.mixpanel.com'
const SUPER_PROPERTIES = { platform: 'web' }

export const initAnalytics = () => {
  const token = import.meta.env.VITE_MIXPANEL_TOKEN
  if (!token) return

  mixpanel.init(token, {
    api_host: MIXPANEL_EU_API_HOST,
    opt_out_tracking_by_default: true,
    persistence: 'localStorage',
    autocapture: false,
    track_pageview: false,
  })

  const adapter: AnalyticsAdapter = {
    track: (event, props) => mixpanel.track(event, props),
    identify: (userId) => mixpanel.identify(userId),
    reset: () => mixpanel.reset(),
    setConsent: (granted) => {
      if (!granted) {
        mixpanel.opt_out_tracking()

        return
      }
      mixpanel.opt_in_tracking()
      mixpanel.register(SUPER_PROPERTIES)
    },
    setProfile: (props) => mixpanel.people.set(props),
  }

  registerAnalyticsAdapter(adapter)
}
