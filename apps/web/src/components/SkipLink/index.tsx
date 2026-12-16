import { useCallback, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../utils/focusRing'
import { MAIN_ID, focusMain } from '../../utils/mainLandmark'

/**
 * First tab stop of the app: jumps over the sidebar to `<main>`. Visible only while focused.
 * The click is handled in script so the URL hash stays untouched (the router and the page
 * transition both watch `location.hash`).
 */
const SkipLink = () => {
  const { t } = useTranslation()
  const handleClick = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    focusMain()
  }, [])

  return (
    <a
      href={`#${MAIN_ID}`}
      onClick={handleClick}
      className={`sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-toast focus:rounded-lg focus:bg-action focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-action-foreground ${FOCUS_RING}`}
    >
      {t('a11y.skipToContent')}
    </a>
  )
}

export default SkipLink
