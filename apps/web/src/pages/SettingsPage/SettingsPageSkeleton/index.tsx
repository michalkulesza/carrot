import {
  DESKTOP_QUERY,
  useMediaQuery,
} from '../../../components/Auth/FeatureOrbit/useMediaQuery'
import DesktopHomeSkeleton from './DesktopHomeSkeleton'
import PhoneSettingsSkeleton from './PhoneSettingsSkeleton'
import SubPageSkeleton, { type SettingsSubPage } from './SubPageSkeleton'

const SETTINGS_ROOT = '/settings'
const SUB_PAGES: readonly SettingsSubPage[] = [
  'household',
  'allergies',
  'categories',
  'my-recipes',
]

const getSubPage = (pathname: string): SettingsSubPage | null => {
  const [section] = pathname
    .replace(/\/+$/, '')
    .slice(SETTINGS_ROOT.length)
    .split('/')
    .filter(Boolean)

  return SUB_PAGES.find((page) => page === section) ?? null
}

interface SettingsPageSkeletonProps {
  /** The location being loaded, to draw the matching desktop sub-page. */
  pathname?: string
}

/** Decorative twin of the settings page (phone long page, desktop cards or a desktop sub-page). */
const SettingsPageSkeleton = ({ pathname = '' }: SettingsPageSkeletonProps) => {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  if (!isDesktop) return <PhoneSettingsSkeleton />

  const subPage = pathname.startsWith(`${SETTINGS_ROOT}/`)
    ? getSubPage(pathname)
    : null

  return subPage ? <SubPageSkeleton page={subPage} /> : <DesktopHomeSkeleton />
}

export default SettingsPageSkeleton
