import { Info, LogIn, UserPlus } from 'react-feather'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../utils/focusRing'

const LINK_CLASS = `flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors motion-reduce:transition-none ${FOCUS_RING}`
const QUIET_LINK_CLASS = `${LINK_CLASS} text-ink-secondary hover:bg-control-hover/60 hover:text-ink`
const PRIMARY_LINK_CLASS = `${LINK_CLASS} bg-action text-action-foreground hover:brightness-95`

const PublicSidebar = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const loginPath = `/login?next=${encodeURIComponent(location.pathname)}`
  // Every link here opens a new tab; say so for screen reader users (WCAG 3.2.5 advisory).
  const newTabHint = (
    <span className="sr-only"> ({t('a11y.opensInNewTab')})</span>
  )

  return (
    <aside className="hidden md:flex w-72.5 shrink-0 sticky top-0 h-screen flex-col px-3 py-4">
      <Link
        to="/marketing"
        target="_blank"
        rel="noreferrer"
        className={`mb-5 flex cursor-pointer items-center gap-2 rounded-lg px-1 ${FOCUS_RING}`}
      >
        <img src="/favicon.svg" alt="" className="h-7 w-7 rounded-lg" />
        <span className="text-subtitle font-bold tracking-tight">Carrot</span>
        {newTabHint}
      </Link>
      <nav
        aria-label={t('nav.mainNavigation')}
        className="flex flex-col gap-0.5"
      >
        <Link
          to="/marketing"
          target="_blank"
          rel="noreferrer"
          className={QUIET_LINK_CLASS}
        >
          <Info aria-hidden="true" size={18} />
          {t('publicShare.about')}
          {newTabHint}
        </Link>
        <Link
          to={loginPath}
          target="_blank"
          rel="noreferrer"
          className={QUIET_LINK_CLASS}
        >
          <LogIn aria-hidden="true" size={18} />
          {t('publicShare.login')}
          {newTabHint}
        </Link>
        <Link
          to="/register"
          target="_blank"
          rel="noreferrer"
          className={PRIMARY_LINK_CLASS}
        >
          <UserPlus aria-hidden="true" size={18} />
          {t('publicShare.register')}
          {newTabHint}
        </Link>
      </nav>
    </aside>
  )
}

export default PublicSidebar
