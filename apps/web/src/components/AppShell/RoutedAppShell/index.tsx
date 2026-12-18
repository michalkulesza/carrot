import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  Route,
  useLocation,
  useNavigate,
  type Location,
} from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import type {
  AllergenRecheckStatus,
  ImportJob,
  RecipeOut,
  RecipeStats,
  UserPreferences,
} from '@carrot/shared/types'
import BottomNav from '../../BottomNav'
import PageTransition from '../../PageTransition'
import Sidebar from '../../Sidebar'
import RegionErrorBoundary from '../../RegionErrorBoundary'
import PageSkeleton from '../../PageSkeleton'
import RecipeDetailModalSkeleton from '../../RecipeDetailModal/RecipeDetailModalSkeleton'
import ResumeTimersModal from '../../ResumeTimersModal'
import ExpiredTimersModal from '../../ExpiredTimersModal'
import HouseholdGate from '../../HouseholdGate'
import SkipLink from '../../SkipLink'
import { focusMain, MAIN_ID } from '../../../utils/mainLandmark'
import AddRecipeFab from '../AddRecipeFab'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import SentryRoutes from '../../../routing/SentryRoutes'
import HomePage from '../../../pages/HomePage'
import NotFoundPage from '../../../pages/NotFoundPage'
import { useHousehold } from '../../../context/useHousehold'
import { useRouteNavigation } from '../../../routing/useRouteNavigation'
import { getContentLocation } from '../../../routing/contentLocation'
import {
  addRecipePath,
  isRecipeId,
  legacyRecipesRedirect,
  RECIPES_PATH,
  parseAddRecipeFocus,
  parseImportMode,
  parseStep,
} from '../../../routing/routeState'
import { getAllergenRecheckStatus } from '../../../api/client'

// Each page and overlay is its own chunk; HomePage stays static as the landing route.
const RecipesPage = lazy(() => import('../../../pages/RecipesPage'))
const MealPlanPage = lazy(() => import('../../../pages/MealPlanPage'))
const ShoppingListPage = lazy(() => import('../../../pages/ShoppingListPage'))
const SettingsPage = lazy(() => import('../../../pages/SettingsPage'))
const AddRecipeModal = lazy(() => import('../../AddRecipeModal'))
const PublicRecipeOverlay = lazy(() => import('../PublicRecipeOverlay'))
const RecipeRouteOverlay = lazy(() => import('../RecipeRouteOverlay'))

/** Matches Tailwind's `md` breakpoint, where the sidebar replaces the bottom nav. */
const SIDEBAR_MEDIA_QUERY = '(min-width: 768px)'
/** Overlay errors render as a centred card above the page. */
const OVERLAY_FALLBACK_CLASS =
  'fixed left-1/2 top-1/2 z-modal w-[min(90vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-surface-raised shadow-lg'
const POLL_BASE_MS = 1000
const POLL_MAX_MS = 15_000

/** First path segment: `/settings/allergies` and `/settings` are the same section. */
const getSection = (pathname: string) => pathname.split('/')[1] ?? ''

interface RoutedAppShellProps {
  recipes: RecipeOut[]
  recipesLoading: boolean
  recipesError: boolean
  onRetryRecipes: () => void
  preferences: UserPreferences | null
  stats: RecipeStats | null
  onRecipeUpdated: (recipe: RecipeOut) => void
  onRecipeDeleted: (id: string) => void
  onStatsRefresh: () => void
  onPreferencesChange: (preferences: UserPreferences) => void
  importJobs: ImportJob[]
  onRetryImportJob: (id: string) => Promise<unknown>
  onImportAnywayImportJob: (id: string) => Promise<unknown>
  onDismissImportJob: (id: string) => Promise<unknown>
  onContinueImportManually: (url: string | null) => void
  onRecipeSaved: () => void
  seedImportJob: (job: ImportJob) => void
  onPublicRecipeAdded: (recipe: RecipeOut) => Promise<void>
}

const RoutedAppShell = ({
  recipes,
  recipesLoading,
  recipesError,
  onRetryRecipes,
  preferences,
  stats,
  onRecipeUpdated,
  onRecipeDeleted,
  onStatsRefresh,
  onPreferencesChange,
  importJobs,
  onRetryImportJob,
  onImportAnywayImportJob,
  onDismissImportJob,
  onContinueImportManually,
  onRecipeSaved,
  seedImportJob,
  onPublicRecipeAdded,
}: RoutedAppShellProps) => {
  const location = useLocation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { t } = useTranslation()
  const { activeHouseholdId } = useHousehold()
  const previousAllergenStatus = useRef<{
    householdId: string
    status: AllergenRecheckStatus
  } | null>(null)
  // Back off while a recheck makes no progress; any progress resets to fast polling.
  const recheckPoll = useRef({ updatedAt: 0, completed: -1, stagnant: 0 })
  const { data: allergenRecheckStatus } = useQuery({
    queryKey: ['allergen-recheck-status', activeHouseholdId],
    queryFn: getAllergenRecheckStatus,
    enabled: Boolean(activeHouseholdId),
    refetchInterval: (query) => {
      const status = query.state.data
      // No data yet (first fetch pending) or the request failed: stop; refocus/invalidation retries.
      if (!status || query.state.status === 'error') return false
      if (status.done) return false

      const poll = recheckPoll.current
      if (poll.updatedAt !== query.state.dataUpdatedAt) {
        poll.stagnant =
          status.completed === poll.completed ? poll.stagnant + 1 : 0
        poll.completed = status.completed
        poll.updatedAt = query.state.dataUpdatedAt
      }

      return Math.min(POLL_MAX_MS, POLL_BASE_MS * 2 ** poll.stagnant)
    },
  })

  useEffect(() => {
    if (!activeHouseholdId || !allergenRecheckStatus) return
    const previous = previousAllergenStatus.current
    const prior =
      previous?.householdId === activeHouseholdId ? previous.status : null
    if (prior && allergenRecheckStatus.completed > prior.completed) {
      void qc.invalidateQueries({ queryKey: ['recipes'] })
    }
    if (prior && !prior.done && allergenRecheckStatus.done) {
      void qc.invalidateQueries({ queryKey: ['recipes'] })
      if (allergenRecheckStatus.failed > 0) {
        toast.danger(
          t('settings.allergenRecheckFailed', {
            failed: allergenRecheckStatus.failed,
          })
        )
      } else {
        toast.success(t('settings.allergenRecheckComplete'))
      }
    }
    previousAllergenStatus.current = {
      householdId: activeHouseholdId,
      status: allergenRecheckStatus,
    }
  }, [activeHouseholdId, allergenRecheckStatus, qc, t])
  const { openAddRecipe, closeOverlay, openRecipe } = useRouteNavigation()
  const contentLocation = getContentLocation(location)
  const sectionRef = useRef(getSection(contentLocation.pathname))
  // After the page changed: send focus to <main> when the section changed, or when the click
  // that caused it unmounted the focused element. Overlays do not change contentLocation, so
  // opening or closing one never lands here, and a focused dialog is never disturbed.
  const handleDisplayedPathnameChange = useCallback((displayed: Location) => {
    const section = getSection(displayed.pathname)
    const sectionChanged = section !== sectionRef.current
    sectionRef.current = section
    const active = document.activeElement
    if (active?.closest('[role="dialog"], [role="alertdialog"]')) return

    const focusLost = !active || active === document.body || !active.isConnected
    if (sectionChanged || focusLost) focusMain()
  }, [])
  const isHome = contentLocation.pathname === '/'
  const isAddRoute = location.pathname === '/recipe/new'
  const isRecipeRoute = location.pathname.startsWith('/recipe/') && !isAddRoute
  const importMode = parseImportMode(
    new URLSearchParams(location.search).get('mode')
  )
  const addRecipeFocus = parseAddRecipeFocus(
    new URLSearchParams(location.search).get('focus')
  )
  const recipesPage = (
    <RecipesPage
      recipes={recipes}
      loading={recipesLoading}
      error={recipesError}
      onRetry={onRetryRecipes}
      onRecipeDeleted={onRecipeDeleted}
      onAddRecipe={() => openAddRecipe()}
    />
  )
  const showSidebar = useMediaQuery(SIDEBAR_MEDIA_QUERY)
  const sidebarImports = useMemo(
    () => ({
      jobs: importJobs,
      onRetry: onRetryImportJob,
      onImportAnyway: onImportAnywayImportJob,
      onDismiss: onDismissImportJob,
      onContinueManually: onContinueImportManually,
    }),
    [
      importJobs,
      onRetryImportJob,
      onImportAnywayImportJob,
      onDismissImportJob,
      onContinueImportManually,
    ]
  )
  // Mount AddRecipeModal on first open only, then keep it so its exit transition can play.
  const [addModalMounted, setAddModalMounted] = useState(isAddRoute)
  if (isAddRoute && !addModalMounted) setAddModalMounted(true)

  useEffect(() => {
    if (!isAddRoute) return
    const mode = new URLSearchParams(location.search).get('mode')
    if (mode && mode !== importMode)
      navigate(addRecipePath('url', addRecipeFocus), {
        replace: true,
        state: location.state,
      })
  }, [
    addRecipeFocus,
    importMode,
    isAddRoute,
    location.search,
    location.state,
    navigate,
  ])

  useEffect(() => {
    const target = legacyRecipesRedirect(location)
    if (target) navigate(target, { replace: true, state: location.state })
  }, [location, navigate])

  useEffect(() => {
    if (location.pathname !== '/' && location.pathname !== RECIPES_PATH) return
    if (legacyRecipesRedirect(location)) return

    const params = new URLSearchParams(location.search)
    const recipeId = params.get('recipe')
    if (!isRecipeId(recipeId)) return

    const step = parseStep(params.get('step'))
    params.delete('recipe')
    params.delete('step')
    const search = params.toString()
    const background = { ...location, search: search ? `?${search}` : '' }

    openRecipe(recipeId, { step: step ?? undefined, background })
  }, [location, openRecipe])

  return (
    <div className="min-h-dvh w-full bg-background">
      <SkipLink />
      <div className="md:max-w-screen-2xl md:mx-auto md:flex md:min-h-dvh">
        {showSidebar && (
          <RegionErrorBoundary
            region="sidebar"
            fallbackClassName="hidden md:flex w-64 shrink-0"
          >
            <Sidebar
              hideNextMeal={isHome || location.pathname.startsWith('/r/')}
              hideImports={isHome}
              recipeCount={recipes.length}
              recipes={recipes}
              recipesLoading={recipesLoading}
              imports={sidebarImports}
            />
          </RegionErrorBoundary>
        )}
        {/* The page's only <main>. It sits outside PageTransition so it stays mounted (one landmark, stable focus target) while pages cross-fade. */}
        <main
          id={MAIN_ID}
          tabIndex={-1}
          className="flex-1 min-w-0 pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom))] outline-none md:pb-0"
        >
          <PageTransition
            location={contentLocation}
            onDisplayedPathnameChange={handleDisplayedPathnameChange}
          >
            {(displayLocation) => {
              const gateFallback = (
                <PageSkeleton pathname={displayLocation.pathname} />
              )

              return (
                <Suspense
                  fallback={
                    <PageSkeleton pathname={displayLocation.pathname} />
                  }
                >
                  <RegionErrorBoundary
                    region="page"
                    showBackLink
                    fallbackClassName="min-h-[60vh]"
                    resetKeys={[displayLocation.pathname]}
                  >
                    {displayLocation.pathname.startsWith('/r/') ? (
                      recipesPage
                    ) : (
                      <SentryRoutes location={displayLocation}>
                        <Route
                          path="/"
                          element={
                            <HouseholdGate fallback={gateFallback}>
                              <HomePage
                                recipes={recipes}
                                recipesLoading={recipesLoading}
                                recipesError={recipesError}
                                onRetryRecipes={onRetryRecipes}
                                imports={sidebarImports}
                              />
                            </HouseholdGate>
                          }
                        />
                        <Route
                          path={RECIPES_PATH}
                          element={
                            <HouseholdGate fallback={gateFallback}>
                              {recipesPage}
                            </HouseholdGate>
                          }
                        />
                        <Route
                          path="/plan"
                          element={
                            <HouseholdGate fallback={gateFallback}>
                              <MealPlanPage
                                recipes={recipes}
                                preferences={preferences}
                              />
                            </HouseholdGate>
                          }
                        />
                        <Route
                          path="/shopping"
                          element={
                            <HouseholdGate fallback={gateFallback}>
                              <ShoppingListPage />
                            </HouseholdGate>
                          }
                        />
                        <Route
                          path="/settings/*"
                          element={
                            <SettingsPage
                              stats={stats}
                              allergenRecheckStatus={
                                allergenRecheckStatus ?? null
                              }
                              onStatsRefresh={onStatsRefresh}
                              preferences={preferences}
                              onPreferencesChange={onPreferencesChange}
                            />
                          }
                        />
                        <Route path="*" element={<NotFoundPage />} />
                      </SentryRoutes>
                    )}
                  </RegionErrorBoundary>
                </Suspense>
              )
            }}
          </PageTransition>
        </main>
      </div>
      <BottomNav onAddRecipe={() => openAddRecipe()} />
      {contentLocation.pathname !== RECIPES_PATH && (
        <AddRecipeFab onAddRecipe={() => openAddRecipe()} />
      )}
      <AnimatePresence>
        {location.pathname.startsWith('/r/') && (
          <Suspense key="public-recipe-overlay" fallback={null}>
            <RegionErrorBoundary
              region="overlay"
              showBackLink
              fallbackClassName={OVERLAY_FALLBACK_CLASS}
              resetKeys={[location.pathname]}
            >
              <PublicRecipeOverlay
                location={location}
                onAdded={onPublicRecipeAdded}
              />
            </RegionErrorBoundary>
          </Suspense>
        )}
        {isRecipeRoute && (
          <Suspense
            key="recipe-overlay"
            fallback={<RecipeDetailModalSkeleton onClose={closeOverlay} />}
          >
            <RegionErrorBoundary
              region="overlay"
              showBackLink
              fallbackClassName={OVERLAY_FALLBACK_CLASS}
              resetKeys={[location.pathname]}
            >
              <RecipeRouteOverlay
                location={location}
                recipes={recipes}
                onUpdated={onRecipeUpdated}
                onDeleted={onRecipeDeleted}
              />
            </RegionErrorBoundary>
          </Suspense>
        )}
      </AnimatePresence>
      {addModalMounted && (
        <Suspense fallback={null}>
          <RegionErrorBoundary
            region="overlay"
            showBackLink
            fallbackClassName={OVERLAY_FALLBACK_CLASS}
            resetKeys={[location.pathname]}
          >
            <AddRecipeModal
              isOpen={isAddRoute}
              initialImportMode={importMode}
              initialFocus={addRecipeFocus}
              onImportModeChange={(mode) =>
                navigate(addRecipePath(mode), {
                  replace: true,
                  state: location.state,
                })
              }
              onClose={() => closeOverlay()}
              onSaved={onRecipeSaved}
              onImportEnqueued={(job) => {
                seedImportJob(job)
              }}
            />
          </RegionErrorBoundary>
        </Suspense>
      )}
      <ResumeTimersModal />
      <ExpiredTimersModal />
    </div>
  )
}

export default RoutedAppShell
