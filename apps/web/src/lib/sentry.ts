import { useEffect } from 'react'
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router-dom'
import * as Sentry from '@sentry/react'

const sentryEnvironment = import.meta.env.DEV ? 'development' : 'production'

const sentryOptions: Sentry.BrowserOptions = {
  environment: sentryEnvironment,
  dsn: import.meta.env.VITE_SENTRY_DSN,
  enabled: !import.meta.env.DEV,
  tracesSampleRate: 1.0,
  integrations: [
    Sentry.reactRouterV7BrowserTracingIntegration({
      useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
    }),
    Sentry.feedbackIntegration({
      autoInject: true,
      showName: false,
      showEmail: false,
      useSentryUser: { email: 'email' },
      enableScreenshot: true,
      colorScheme: 'system',
    }),
  ],
}

export const initSentry = (): void => {
  Sentry.init(sentryOptions)
}
