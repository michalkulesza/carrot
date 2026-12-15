import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { settingsHashes } from '../../routing/routeState'

/** Scrolls to and focuses the `/settings#section` target; unknown hashes fall back to plain `/settings`. */
export const useSettingsHashScroll = () => {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (!location.hash) return
    if (!settingsHashes.has(location.hash)) {
      navigate('/settings', { replace: true })

      return
    }
    const target = document.getElementById(location.hash.slice(1))
    if (!target) return
    target.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
      block: 'start',
    })
    target.focus({ preventScroll: true })
  }, [location.hash, location.key, navigate])
}
