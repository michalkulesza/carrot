import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import LanguageSwitcher from '../../LanguageSwitcher'
import AuthBrand from '../AuthBrand'
import FeatureOrbit from '../FeatureOrbit'

const MAIN_CLASS =
  'relative flex min-h-dvh flex-col bg-surface-raised text-ink lg:items-center lg:justify-center lg:overflow-hidden lg:bg-surface-page lg:bg-[radial-gradient(var(--color-line-strong)_1.2px,transparent_1.3px)] lg:bg-size-[22px_22px]'

const CARD_CLASS =
  'flex flex-1 flex-col justify-center gap-4.5 px-5.5 pt-2 pb-10 lg:relative lg:z-overlay lg:w-100 lg:flex-none lg:-translate-x-37.5 lg:justify-start lg:rounded-3xl lg:bg-surface-raised lg:px-9 lg:py-8.5 lg:shadow-auth-card'

// Matches Tailwind's lg breakpoint, where the orbit becomes visible; below it the orbit is not mounted.
const ORBIT_QUERY = '(min-width: 64rem)'

/** Layout route for the auth pages: the chrome (orbit, brand) stays mounted across them. */
const AuthLayout = () => {
  const showOrbit = useMediaQuery(ORBIT_QUERY)

  return (
    <main className={MAIN_CLASS}>
      <div className="absolute top-0 right-0 z-nav size-0">
        <LanguageSwitcher />
      </div>
      {showOrbit && <FeatureOrbit />}
      <AuthBrand className="flex px-5.5 pt-5 lg:hidden" />
      <div className={CARD_CLASS}>
        <AuthBrand className="hidden lg:flex" />
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </div>
    </main>
  )
}

export default AuthLayout
