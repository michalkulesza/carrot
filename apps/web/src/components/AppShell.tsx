import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus } from 'react-feather'
import { AnimatePresence, useIsPresent } from 'framer-motion'
import {
  Route,
  useLocation,
  useNavigate,
  type Location,
} from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ModalContainer, ModalDialog, toast } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import i18n from '../i18n'
import BottomNav from './BottomNav'
import PageTransition from './PageTransition'
import Sidebar from './Sidebar'
import { SidebarFoldProvider } from '../context/SidebarFoldContext'
import RegionErrorBoundary from './RegionErrorBoundary'
import SentryRoutes from '../routing/SentryRoutes'
import AddRecipeModal from './AddRecipeModal'
import ResumeTimersModal from './ResumeTimersModal'
import ExpiredTimersModal from './ExpiredTimersModal'
import RecipesPage from '../pages/RecipesPage'
import MealPlanPage from '../pages/MealPlanPage'
import ShoppingListPage from '../pages/ShoppingListPage'
import SettingsPage from '../pages/SettingsPage'
import { useAuth } from '../context/AuthContext'
import { HouseholdProvider } from '../context/HouseholdContext'
import HouseholdGate from './HouseholdGate'
import { TimerProvider } from '../context/TimerContext'
import {
  useRecipe,
  useRecipes,
  useRecipeStats,
} from '@carrot/shared/hooks/useRecipes'
import { useHouseholds } from '@carrot/shared/hooks/useHouseholds'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import AnalyticsConsentBanner from './AnalyticsConsentBanner'
import { useImportJobs } from '@carrot/shared/hooks/useImportJobs'
import type {
  AllergenRecheckStatus,
  ImportJob,
  RecipeOut,
  UserPreferences,
} from '@carrot/shared/types'
import PublicRecipePage from '../pages/PublicRecipePage'
import { useHousehold } from '../context/HouseholdContext'
import RecipeDetailModal from './RecipeDetailModal'
import {
  isNewStepNavigation,
  stepNavigationToken,
  type StepRequest,
} from './RecipeDetailModal/cookStart'
import {
  RouteNavigationProvider,
  getRoutedBackground,
  useRouteNavigation,
} from '../routing/RouteNavigationContext'
import {
  addRecipePath,
  isRecipeId,
  parseAddRecipeFocus,
  parseImportMode,
  parseStep,
} from '../routing/routeState'
import { getActiveAllergens } from '../pages/RecipesPage/helpers'
import { getAllergenRecheckStatus } from '../api/client'
import Modal from './AnimatedModal'

const AddRecipeFab = ({ onAddRecipe }: { onAddRecipe: () => void }) => {
  const { t } = useTranslation()
  const { households } = useHousehold()
  if (households.length === 0) return null

  return (
    <button
      onClick={onAddRecipe}
      className="hidden md:flex fixed bottom-24 right-8 w-14 h-14 rounded-full bg-action text-action-foreground shadow-xl items-center justify-center text-2xl hover:scale-105 active:scale-95 transition-transform z-40 cursor-pointer"
      aria-label={t('nav.addRecipe')}
    >
      <Plus size={20} strokeWidth={2.5} />
    </button>
  )
}

const PublicRecipeOverlay = ({
  onAdded,
  location,
}: {
  onAdded: (recipe: RecipeOut) => Promise<void>
  location: Location
}) => {
  const { households, activeHouseholdId } = useHousehold()
  const navigate = useNavigate()
  useEffect(() => {
    console.log('[PublicShare] authenticated recipe overlay mounted')
  }, [])

  return (
    <PublicRecipePage
      token={location.pathname.split('/')[2]}
      signedIn
      households={households}
      activeHouseholdId={activeHouseholdId}
      onAdded={onAdded}
      onClose={() => navigate('/')}
    />
  )
}

interface RecipeRouteOverlayProps {
  location: Location
  recipes: RecipeOut[]
  onUpdated: (recipe: RecipeOut) => void
  onDeleted: (id: string) => void
}

const RecipeRouteOverlay = ({
  location,
  recipes,
  onUpdated,
  onDeleted,
}: RecipeRouteOverlayProps) => {
  const isPresent = useIsPresent()
  const navigate = useNavigate()
  const { activeHouseholdId, activeHousehold } = useHousehold()
  const { preferences } = usePreferences()
  const { openRelatedRecipe, openCookMode, closeCookMode, closeOverlay } =
    useRouteNavigation()
  const recipeId = location.pathname.split('/')[2] ?? null
  const validId = isRecipeId(recipeId) ? recipeId : null
  const initialRecipe = recipes.find((recipe) => recipe.id === validId)
  const {
    data: recipe,
    isLoading,
    isError,
    refetch,
  } = useRecipe(validId, activeHouseholdId ?? 'personal', initialRecipe)
  const rawStep = new URLSearchParams(location.search).get('step')
  const consumedStep = useRef<string | null>(null)
  const [stepRequest, setStepRequest] = useState<StepRequest | null>(null)
  const nextNonce = useRef(0)
  const handleStepHandled = useCallback(() => setStepRequest(null), [])
  const initialMode = (location.state as { recipeMode?: 'editing' } | null)
    ?.recipeMode
  const activeAllergens = getActiveAllergens(activeHousehold, preferences)

  const hasRecipe = Boolean(recipe)
  // One effect owns every replace-navigation so they cannot fight.
  useEffect(() => {
    if (!isPresent) return
    const params = new URLSearchParams(location.search)
    // Hand a ?step= to the modal as a one-shot request (once per navigation).
    if (
      hasRecipe &&
      isNewStepNavigation(consumedStep.current, location.key, rawStep)
    ) {
      const step = parseStep(rawStep)
      consumedStep.current = stepNavigationToken(location.key, rawStep ?? '')
      if (step) setStepRequest({ ...step, nonce: nextNonce.current++ })
    }
    const stripStep = hasRecipe && params.has('step')
    const strayHash = Boolean(location.hash) && location.hash !== '#cook'
    if (!stripStep && !strayHash) return
    params.delete('step')
    const query = params.toString()
    navigate(
      `${location.pathname}${query ? `?${query}` : ''}${strayHash ? '' : location.hash}`,
      { replace: true, state: location.state }
    )
  }, [
    hasRecipe,
    rawStep,
    location.key,
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
    isPresent,
  ])

  if (!validId)
    return (
      <RouteMessage title="recipes.recipeUnavailable" onClose={closeOverlay} />
    )
  if (isLoading) return <RouteMessage title="common.loading" />
  if (isError || !recipe)
    return (
      <RouteMessage
        title="recipes.recipeUnavailable"
        onClose={closeOverlay}
        retry={isError ? () => void refetch() : undefined}
      />
    )

  return (
    <RecipeDetailModal
      isExiting={!isPresent}
      recipe={recipe}
      onClose={() => closeOverlay()}
      onUpdated={onUpdated}
      onDeleted={(id) => {
        onDeleted(id)
        closeOverlay(true)
      }}
      onOpenRecipe={openRelatedRecipe}
      initialMode={initialMode}
      activeAllergens={activeAllergens}
      stepRequest={stepRequest}
      onStepHandled={handleStepHandled}
      cookModeOpen={location.hash === '#cook'}
      onOpenCookMode={openCookMode}
      onCloseCookMode={closeCookMode}
    />
  )
}

const RouteMessage = ({
  title,
  onClose,
  retry,
}: {
  title: string
  onClose?: () => void
  retry?: () => void
}) => {
  const { t } = useTranslation()

  return (
    <Modal
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose?.()
      }}
    >
      <ModalContainer size="sm">
        <ModalDialog
          aria-label={t(title)}
          aria-live="polite"
          className="w-full max-w-sm rounded-xl bg-surface-raised p-6 text-center shadow-xl"
        >
          <h2 className="text-lg font-semibold">{t(title)}</h2>
          <div className="mt-5 flex justify-center gap-3">
            {retry && (
              <button
                className="rounded-lg bg-action px-4 py-2 text-action-foreground"
                onClick={retry}
              >
                {t('common.tryAgain')}
              </button>
            )}
            {onClose && (
              <button className="rounded-lg border px-4 py-2" onClick={onClose}>
                {t('common.close')}
              </button>
            )}
          </div>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

interface RoutedAppShellProps {
  recipes: RecipeOut[]
  recipesLoading: boolean
  preferences: UserPreferences | null
  stats: import('@carrot/shared/types').RecipeStats | null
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
  const background = getRoutedBackground(location)
  const contentLocation =
    background ??
    (location.pathname.startsWith('/recipe/')
      ? { ...location, pathname: '/', search: '', hash: '', state: null }
      : location)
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
    if (location.pathname !== '/') return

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
      <div className="md:max-w-screen-2xl md:mx-auto md:flex md:min-h-screen">
        <RegionErrorBoundary
          region="sidebar"
          fallbackClassName="hidden md:flex w-64 shrink-0"
        >
          <Sidebar
            hideNextMeal={location.pathname.startsWith('/r/')}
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
        <div className="flex-1 min-w-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
          <PageTransition location={contentLocation}>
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
                    path="/settings"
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
                  <Route
                    path="*"
                    element={<HouseholdGate>{recipesPage}</HouseholdGate>}
                  />
                </SentryRoutes>
              )
            }
          </PageTransition>
        </div>
      </div>
      <BottomNav onAddRecipe={() => openAddRecipe()} />
      {contentLocation.pathname !== '/' && (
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
          navigate('/')
        }}
      />
      <ResumeTimersModal />
      <ExpiredTimersModal />
    </div>
  )
}

const AppShell = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const handlePublicRecipeAdded = useCallback(
    async (recipe: RecipeOut) => {
      await qc.invalidateQueries({ queryKey: ['recipes'] })
      navigate(`/recipe/${recipe.id}`)
    },
    [navigate, qc]
  )

  const { households } = useHouseholds()
  const hasHousehold = households.length > 0
  const { recipes, isLoading: recipesLoading } = useRecipes(hasHousehold)
  const { data: statsData } = useRecipeStats(hasHousehold)
  const stats = statsData ?? null
  const { preferences } = usePreferences()
  const {
    jobs: importJobs,
    seed: seedImportJob,
    retry: retryImportJob,
    importAnyway: importAnywayImportJob,
    dismiss: dismissImportJob,
  } = useImportJobs(
    hasHousehold && user
      ? `${user.id}:${user.active_household_id ?? 'personal'}`
      : null
  )

  useEffect(() => {
    if (preferences?.language) void i18n.changeLanguage(preferences.language)
  }, [preferences?.language])

  // Ref starts at the current id so this effect skips the initial mount and only fires on actual switches
  const prevHouseholdId = useRef(user?.active_household_id)
  useEffect(() => {
    if (prevHouseholdId.current === user?.active_household_id) return
    prevHouseholdId.current = user?.active_household_id
    void qc.invalidateQueries({ queryKey: ['recipes'] })
    void qc.invalidateQueries({ queryKey: ['recipes', 'stats'] })
    void qc.invalidateQueries({ queryKey: ['preferences'] })
    void qc.invalidateQueries({ queryKey: ['mealPlan'] })
  }, [user?.active_household_id, qc])

  const handleRecipeUpdated = useCallback(
    (updated: RecipeOut) => {
      qc.setQueryData<RecipeOut[]>(['recipes'], (old = []) =>
        old.map((r) => (r.id === updated.id ? updated : r))
      )
      // The open recipe popup reads its own detail query, so update that too.
      qc.setQueriesData<RecipeOut>(
        { queryKey: ['recipes', 'detail'] },
        (old) => (old && old.id === updated.id ? updated : old)
      )
      void qc.invalidateQueries({ queryKey: ['allergen-recheck-status'] })
    },
    [qc]
  )

  const handleRecipeDeleted = useCallback(
    (id: string) => {
      qc.setQueryData<RecipeOut[]>(['recipes'], (old = []) =>
        old.filter((r) => r.id !== id)
      )
      void qc.invalidateQueries({ queryKey: ['recipes', 'stats'] })
    },
    [qc]
  )

  const handleRecipeSaved = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['recipes'] })
    void qc.invalidateQueries({ queryKey: ['recipes', 'stats'] })
    void qc.invalidateQueries({ queryKey: ['allergen-recheck-status'] })
  }, [qc])

  const handleStatsRefresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['recipes', 'stats'] })
  }, [qc])

  const handlePreferencesChange = useCallback(
    (prefs: UserPreferences) => {
      qc.setQueryData(['preferences'], prefs)
    },
    [qc]
  )

  const openTextImport = useCallback(
    (sourceUrl: string | null) => {
      navigate('/recipe/new?mode=text')
      if (sourceUrl) window.open(sourceUrl, '_blank', 'noopener,noreferrer')
    },
    [navigate]
  )

  return (
    <TimerProvider>
      <HouseholdProvider>
        <RouteNavigationProvider>
          <SidebarFoldProvider>
            <RoutedAppShell
              recipes={recipes}
              recipesLoading={recipesLoading}
              preferences={preferences}
              stats={stats}
              onRecipeUpdated={handleRecipeUpdated}
              onRecipeDeleted={handleRecipeDeleted}
              onStatsRefresh={handleStatsRefresh}
              onPreferencesChange={handlePreferencesChange}
              importJobs={importJobs}
              onRetryImportJob={retryImportJob.mutateAsync}
              onImportAnywayImportJob={importAnywayImportJob.mutateAsync}
              onDismissImportJob={dismissImportJob.mutateAsync}
              onContinueImportManually={openTextImport}
              onRecipeSaved={handleRecipeSaved}
              seedImportJob={seedImportJob}
              onPublicRecipeAdded={handlePublicRecipeAdded}
            />
            <AnalyticsConsentBanner />
          </SidebarFoldProvider>
        </RouteNavigationProvider>
      </HouseholdProvider>
    </TimerProvider>
  )
}

export default AppShell
