import { StrictMode } from 'react'
import * as Sentry from '@sentry/react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { i18nReady } from './i18n'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { initAnalytics } from './lib/analytics'
import { isSafeReturnPath } from './routing/routeState'
import { initSentry } from './lib/sentry'
import { enforceAccessibleToastTiming } from './lib/toastTiming'

initSentry()
initAnalytics()
enforceAccessibleToastTiming()

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'TIMER_NAVIGATE') {
      // Only the app's own return paths; the SW payload is not trusted to navigate elsewhere.
      const url: unknown = event.data.url
      if (typeof url === 'string' && isSafeReturnPath(url)) {
        window.location.assign(url)
      }
    }
  })
}

// A deploy replaces the hashed chunks, so a long-open tab can fail to load a lazy chunk.
// Reload once to pick up the new build; the sessionStorage flag stops a reload loop.
const PRELOAD_RELOAD_KEY = 'carrot-preload-reload'
window.addEventListener('vite:preloadError', () => {
  try {
    if (sessionStorage.getItem(PRELOAD_RELOAD_KEY)) return
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, '1')
  } catch {
    return
  }
  window.location.reload()
})
// The app booted with this build, so a later deploy may trigger one more reload.
window.addEventListener('load', () => {
  window.setTimeout(() => {
    try {
      sessionStorage.removeItem(PRELOAD_RELOAD_KEY)
    } catch {
      // Storage can be unavailable (private mode).
    }
  }, 10_000)
})

// Render once the detected locale's bundle is in, so non-English users never see an English flash.
void i18nReady.then(() => {
  createRoot(document.getElementById('root')!, {
    // React 19 no longer rethrows render errors to window.onerror, so hand them to Sentry explicitly.
    // (Caught errors are reported by the error boundaries themselves.)
    onUncaughtError: Sentry.reactErrorHandler(),
    onRecoverableError: Sentry.reactErrorHandler(),
  }).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>
  )
})
