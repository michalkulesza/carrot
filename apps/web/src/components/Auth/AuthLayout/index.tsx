import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import LanguageSwitcher from '../../LanguageSwitcher'
import SkeletonRegion from '../../Skeleton/SkeletonRegion'
import AuthBrand from '../AuthBrand'
import AuthFormSkeleton from '../AuthFormSkeleton'
import { AUTH_CARD_CLASS, AUTH_MAIN_CLASS } from '../authFrame'
import FeatureOrbit from '../FeatureOrbit'

// Matches Tailwind's lg breakpoint, where the orbit becomes visible; below it the orbit is not mounted.
const ORBIT_QUERY = '(min-width: 64rem)'

/** Layout route for the auth pages: the chrome (orbit, brand) stays mounted across them. */
const AuthLayout = () => {
  const showOrbit = useMediaQuery(ORBIT_QUERY)
  const { pathname } = useLocation()

  return (
    <main className={AUTH_MAIN_CLASS}>
      <div className="absolute top-0 right-0 z-nav size-0">
        <LanguageSwitcher />
      </div>
      {showOrbit && <FeatureOrbit />}
      <AuthBrand className="flex px-5.5 pt-5 lg:hidden" />
      <div className={AUTH_CARD_CLASS}>
        <AuthBrand className="hidden lg:flex" />
        <Suspense
          fallback={
            <SkeletonRegion className="flex flex-col gap-4.5">
              <AuthFormSkeleton pathname={pathname} />
            </SkeletonRegion>
          }
        >
          <Outlet />
        </Suspense>
      </div>
    </main>
  )
}

export default AuthLayout
