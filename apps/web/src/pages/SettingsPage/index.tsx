import { Navigate, useLocation } from 'react-router-dom'
import {
  DESKTOP_QUERY,
  useMediaQuery,
} from '../../components/Auth/FeatureOrbit/useMediaQuery'
import DesktopLayout from './DesktopLayout'
import PhoneLayout, { type SettingsPageProps } from './PhoneLayout'

const SETTINGS_ROOT = '/settings'

const SettingsPage = (props: SettingsPageProps) => {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const { pathname } = useLocation()
  const isSubPage = pathname.replace(/\/+$/, '') !== SETTINGS_ROOT

  if (isDesktop) return <DesktopLayout {...props} />
  // Phones keep the single long page; sub-page URLs fall back to it.
  if (isSubPage) return <Navigate to={SETTINGS_ROOT} replace />

  return <PhoneLayout {...props} />
}

export default SettingsPage
