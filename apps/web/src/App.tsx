import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, useLocation } from 'react-router-dom'
import SentryRoutes from './routing/SentryRoutes'
import { ToastProvider } from '@heroui/react'
import { ApiClientProvider } from '@carrot/shared/api/context'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { CookingModeProvider } from './context/CookingModeContext'
import ProtectedRoute from './components/ProtectedRoute'
import AppShell from './components/AppShell'
import { webClient } from './api/client'
import { useAuth } from './context/useAuth'
import PublicSidebar from './components/PublicSidebar'
import SkipLink from './components/SkipLink'
import { MAIN_ID } from './utils/mainLandmark'
import GetAppScreen from './components/GetAppScreen'
import { TimerProvider } from './context/TimerContext'
import DocumentTitle from './components/DocumentTitle'
import LiveAnnouncer from './components/LiveAnnouncer'
import AuthFrameSkeleton from './components/Auth/AuthFrameSkeleton'
import PageSkeleton from './components/PageSkeleton'
import PublicRecipeSkeleton from './components/RecipeDetailModal/PublicRecipeSkeleton'
import { createQueryClient } from './lib/queryClient'

const AuthLayout = lazy(() => import('./components/Auth/AuthLayout'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const VerifyPage = lazy(() => import('./pages/VerifyPage'))
const CompleteProfilePage = lazy(() => import('./pages/CompleteProfilePage'))
const PublicRecipePage = lazy(() => import('./pages/PublicRecipePage'))

const queryClient = createQueryClient()

// These are kept fresh by the server-sent event stream, so refocusing the tab must not refetch.
for (const queryKey of [['recipes'], ['mealPlan'], ['shopping-list']]) {
  queryClient.setQueryDefaults(queryKey, { refetchOnWindowFocus: false })
}

const AUTH_PATHS = ['/login', '/register', '/verify', '/complete-profile']

/** Shown while a top-level route chunk loads: the auth card frame, or the page being opened. */
const RouteLoadingFallback = () => {
  const { pathname } = useLocation()

  return AUTH_PATHS.includes(pathname) ? (
    <AuthFrameSkeleton pathname={pathname} />
  ) : (
    <PageSkeleton pathname={pathname} />
  )
}

const PublicRecipeRoute = () => {
  const { user, loading } = useAuth()

  if (loading) return <PublicRecipeLayout />

  return user ? <AppShell /> : <PublicRecipeLayout />
}

const PublicRecipeLayout = () => (
  <TimerProvider>
    <div className="min-h-dvh bg-background md:bg-control">
      <SkipLink />
      <div className="md:mx-auto md:flex md:min-h-dvh md:max-w-screen-2xl">
        <PublicSidebar />
        {/* The page's single <main>; PublicRecipePage renders a plain root. */}
        <main
          id={MAIN_ID}
          tabIndex={-1}
          className="min-w-0 flex-1 pb-[env(safe-area-inset-bottom)] outline-none md:my-2 md:mr-2 md:rounded-xl md:bg-background md:shadow-sm"
        >
          <Suspense fallback={<PublicRecipeSkeleton />}>
            <PublicRecipePage />
          </Suspense>
        </main>
      </div>
    </div>
  </TimerProvider>
)

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ApiClientProvider client={webClient}>
      <BrowserRouter>
        <ThemeProvider>
          <ToastProvider
            placement="bottom"
            className="z-toast max-md:bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom)+5.5rem)]"
          />
          <LiveAnnouncer />
          <DocumentTitle />
          <GetAppScreen />
          <CookingModeProvider>
            <AuthProvider>
              <Suspense fallback={<RouteLoadingFallback />}>
                <SentryRoutes>
                  {/* One shared layout so the orbit animation survives moving between auth pages. */}
                  <Route element={<AuthLayout />}>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/verify" element={<VerifyPage />} />
                    <Route
                      path="/complete-profile"
                      element={<CompleteProfilePage />}
                    />
                  </Route>
                  <Route path="/r/:token" element={<PublicRecipeRoute />} />
                  <Route path="/marketing" element={<PublicRecipeLayout />} />
                  <Route
                    path="/*"
                    element={
                      <ProtectedRoute>
                        <AppShell />
                      </ProtectedRoute>
                    }
                  />
                </SentryRoutes>
              </Suspense>
            </AuthProvider>
          </CookingModeProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ApiClientProvider>
  </QueryClientProvider>
)

export default App
