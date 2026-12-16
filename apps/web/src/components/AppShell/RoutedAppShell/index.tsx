import { useCallback, useEffect, useRef } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  Navigate,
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
import AddRecipeModal from '../../AddRecipeModal'
import ResumeTimersModal from '../../ResumeTimersModal'
import ExpiredTimersModal from '../../ExpiredTimersModal'
import HouseholdGate from '../../HouseholdGate'
import SkipLink from '../../SkipLink'
import { focusMain, MAIN_ID } from '../../../utils/mainLandmark'
import AddRecipeFab from '../AddRecipeFab'
import PublicRecipeOverlay from '../PublicRecipeOverlay'
import RecipeRouteOverlay from '../RecipeRouteOverlay'
import SentryRoutes from '../../../routing/SentryRoutes'
import HomePage from '../../../pages/HomePage'
import RecipesPage from '../../../pages/RecipesPage'
import MealPlanPage from '../../../pages/MealPlanPage'
import ShoppingListPage from '../../../pages/ShoppingListPage'
import SettingsPage from '../../../pages/SettingsPage'
import { useHousehold } from '../../../context/HouseholdContext'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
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

/** First path segment: `/settings/allergies` and `/settings` are the same section. */
const getSection = (pathname: string) => pathname.split('/')[1] ?? ''

interface RoutedAppShellProps {
  recipes: RecipeOut[]
  recipesLoading: boolean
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
  const { data: allergenRecheckStatus } = useQuery({
    queryKey: ['allergen-recheck-status', activeHouseholdId],
    queryFn: getAllergenRecheckStatus,
    enabled: Boolean(activeHouseholdId),
    refetchInterval: (query) => {
      const status = query.state.data
      if (!status) return 15000

      return status.done ? false : 1000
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
      onRecipeUpdated={onRecipeUpdated}
      onRecipeDeleted={onRecipeDeleted}
      onAddRecipe={() => openAddRecipe()}
    />
  )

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
    <div className="min-h-screen bg-background">
      <SkipLink />
      <div className="md:max-w-screen-2xl md:mx-auto md:flex md:min-h-screen">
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
            imports={{
              jobs: importJobs,
              onRetry: onRetryImportJob,
              onImportAnyway: onImportAnywayImportJob,
              onDismiss: onDismissImportJob,
              onContinueManually: onContinueImportManually,
            }}
          />
        </RegionErrorBoundary>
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
            {(displayLocation) =>
              displayLocation.pathname.startsWith('/r/') ? (
                <>
                  <RecipesPage
                    recipes={recipes}
                    loading={recipesLoading}
                    onRecipeUpdated={onRecipeUpdated}
                    onRecipeDeleted={onRecipeDeleted}
                    onAddRecipe={() => openAddRecipe()}
                  />
                </>
              ) : (
                <SentryRoutes location={displayLocation}>
                  <Route
                    path="/"
                    element={
                      <HouseholdGate>
                        <HomePage
                          recipes={recipes}
                          recipesLoading={recipesLoading}
                          imports={{
                            jobs: importJobs,
                            onRetry: onRetryImportJob,
                            onImportAnyway: onImportAnywayImportJob,
                            onDismiss: onDismissImportJob,
                            onContinueManually: onContinueImportManually,
                          }}
                        />
                      </HouseholdGate>
                    }
                  />
                  <Route
                    path={RECIPES_PATH}
                    element={<HouseholdGate>{recipesPage}</HouseholdGate>}
                  />
                  <Route
                    path="/plan"
                    element={
                      <HouseholdGate>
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
                      <HouseholdGate>
                        <ShoppingListPage />
                      </HouseholdGate>
                    }
                  />
                  <Route
                    path="/settings/*"
                    element={
                      <SettingsPage
                        stats={stats}
                        allergenRecheckStatus={allergenRecheckStatus ?? null}
                        onStatsRefresh={onStatsRefresh}
                        preferences={preferences}
                        onPreferencesChange={onPreferencesChange}
                      />
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </SentryRoutes>
              )
            }
          </PageTransition>
        </main>
      </div>
      <BottomNav onAddRecipe={() => openAddRecipe()} />
      {contentLocation.pathname !== RECIPES_PATH && (
        <AddRecipeFab onAddRecipe={() => openAddRecipe()} />
      )}
      <AnimatePresence>
        {location.pathname.startsWith('/r/') && (
          <PublicRecipeOverlay
            key="public-recipe-overlay"
            location={location}
            onAdded={onPublicRecipeAdded}
          />
        )}
        {isRecipeRoute && (
          <RecipeRouteOverlay
            key="recipe-overlay"
            location={location}
            recipes={recipes}
            onUpdated={onRecipeUpdated}
            onDeleted={onRecipeDeleted}
          />
        )}
      </AnimatePresence>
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
      <ResumeTimersModal />
      <ExpiredTimersModal />
    </div>
  )
}

export default RoutedAppShell
