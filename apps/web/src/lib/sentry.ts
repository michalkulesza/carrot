import { useEffect } from 'react'
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router-dom'
import * as Sentry from '@sentry/react'

const sentryEnvironment = import.meta.env.DEV ? 'development' : 'production'

// The feedback widget stays bundled (in the `sentry` chunk): Sentry.lazyLoadIntegration fetches
// from Sentry's CDN, which the CSP's script-src 'self' forbids.
const sentryOptions: Sentry.BrowserOptions = {
  environment: sentryEnvironment,
  dsn: import.meta.env.VITE_SENTRY_DSN,
  enabled: !import.meta.env.DEV,
  tracesSampleRate: 0.1,
  integrations: [
    Sentry.reactRouterV7BrowserTracingIntegration({
      useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
    }),
    Sentry.feedbackIntegration({
      autoInject: false,
      showName: false,
      showEmail: false,
      // Reads the Sentry user at open time; AuthContext only sets `email` there with analytics consent.
      useSentryUser: { email: 'email' },
      enableScreenshot: true,
      colorScheme: 'system',
    }),
  ],
}

const PHONE_QUERY = '(max-width: 767px)'

/** The floating feedback button only shows below `md`, where there is no sidebar Help menu. */
const syncFeedbackWidget = (): void => {
  const feedback = Sentry.getFeedback()
  if (!feedback) return

  const query = window.matchMedia(PHONE_QUERY)
  let widget: ReturnType<typeof feedback.createWidget> | null = null

  const sync = () => {
    if (query.matches && !widget) {
      widget = feedback.createWidget()
    } else if (!query.matches && widget) {
      widget.removeFromDom()
      widget = null
    }
  }

  sync()
  query.addEventListener('change', sync)
}

export const initSentry = (): void => {
  Sentry.init(sentryOptions)
  syncFeedbackWidget()
}
