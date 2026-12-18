import PageSkeleton from '../../PageSkeleton'
import BottomNavSkeleton from './BottomNavSkeleton'
import SidebarSkeleton from './SidebarSkeleton'

interface AppShellSkeletonProps {
  /** Pathname of the page being loaded (its content location, overlays ignored). */
  pathname: string
}

/**
 * The signed-in frame while the session loads: same wrappers as RoutedAppShell, an inert sidebar and
 * bottom nav, and the page skeleton (the one loading region). It needs no providers.
 */
const AppShellSkeleton = ({ pathname }: AppShellSkeletonProps) => (
  <div className="min-h-dvh w-full bg-background">
    <div className="md:max-w-screen-2xl md:mx-auto md:flex md:min-h-dvh">
      <div aria-hidden="true" className="contents">
        <SidebarSkeleton pathname={pathname} />
      </div>
      <main className="flex-1 min-w-0 pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom))] outline-none md:pb-0">
        <PageSkeleton pathname={pathname} />
      </main>
    </div>
    <div aria-hidden="true">
      <BottomNavSkeleton pathname={pathname} />
    </div>
  </div>
)

export default AppShellSkeleton
