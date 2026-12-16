import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getContentLocation } from '../../routing/contentLocation'
import { formatDocumentTitle, getPageTitleKeys } from '../../routing/pageTitle'
import {
  getPageTitleOverride,
  subscribePageTitle,
} from '../../routing/pageTitleStore'

/**
 * Keeps `document.title` in step with the route and language (WCAG 2.4.2). Renders nothing.
 * Mount once inside the router. Overlays do not change the page behind them; a page or overlay
 * that knows a better name (a recipe) calls `usePageTitle`.
 */
const DocumentTitle = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const override = useSyncExternalStore(
    subscribePageTitle,
    getPageTitleOverride
  )

  const routeKeys = getPageTitleKeys(getContentLocation(location).pathname)
  const title = formatDocumentTitle(
    override ? [override] : routeKeys.map((key) => t(key))
  )

  useEffect(() => {
    document.title = title
  }, [title])

  return null
}

export default DocumentTitle
