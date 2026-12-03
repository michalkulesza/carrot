import { Routes } from 'react-router-dom'
import * as Sentry from '@sentry/react'

const SentryRoutes = Sentry.withSentryReactRouterV7Routing(Routes)

export default SentryRoutes
