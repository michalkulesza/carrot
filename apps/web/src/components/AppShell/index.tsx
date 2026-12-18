import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { HOUSEHOLD_SCOPED_QUERY_KEYS } from '@carrot/shared/utils/householdScopedQueryKeys'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'
import { useRecipes, useRecipeStats } from '@carrot/shared/hooks/useRecipes'
import { useHouseholds } from '@carrot/shared/hooks/useHouseholds'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useSeedLanguagePreference } from '@carrot/shared/hooks/useSeedLanguagePreference'
import { useImportJobs } from '@carrot/shared/hooks/useImportJobs'
import type { RecipeOut, UserPreferences } from '@carrot/shared/types'
import { restartLiveEvents } from '../../api/client'
import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'
import i18n from '../../i18n'
import AnalyticsConsentBanner from '../AnalyticsConsentBanner'
import RoutedAppShell from './RoutedAppShell'
import { SidebarFoldProvider } from '../../context/SidebarFoldContext'
import { useAuth } from '../../context/useAuth'
import { HouseholdProvider } from '../../context/HouseholdContext'
import { TimerProvider } from '../../context/TimerContext'
import { RouteNavigationProvider } from '../../routing/RouteNavigationContext'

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

  const { households, isLoading: householdsLoading } = useHouseholds()
  const hasHousehold = households.length > 0
  const {
    recipes,
    isLoading: recipesQueryLoading,
    error: recipesQueryError,
    refetch: refetchRecipes,
  } = useRecipes(hasHousehold)
  // useRecipes is disabled until a household is known, so its own isLoading is false meanwhile.
  const recipesLoading = recipesQueryLoading || householdsLoading
  // Cached recipes stay on screen when a refetch fails; only an empty failed load is an error.
  const recipesError = recipesQueryError !== null && recipes.length === 0
  const handleRetryRecipes = useCallback(() => {
    void refetchRecipes()
  }, [refetchRecipes])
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

  useSeedLanguagePreference(i18n.language)
  useEffect(() => {
    const language = resolveSupportedLocale(preferences?.language)
    if (language) void i18n.changeLanguage(language)
  }, [preferences?.language])

  // Ref starts at the current id so this effect skips the initial mount and only fires on actual switches
  const prevHouseholdId = useRef(user?.active_household_id)
  useEffect(() => {
    if (prevHouseholdId.current === user?.active_household_id) return
    prevHouseholdId.current = user?.active_household_id
    restartLiveEvents()
    // Reset (not just invalidate) so the previous household's data is dropped and the UI shows loading.
    for (const queryKey of HOUSEHOLD_SCOPED_QUERY_KEYS) {
      void qc.resetQueries({ queryKey })
    }
    void qc.invalidateQueries({ queryKey: ['preferences'] })
  }, [user?.active_household_id, qc])

  const handleRecipeUpdated = useCallback(
    (updated: RecipeOut) => {
      qc.setQueryData<RecipeOut[]>(['recipes'], (old) =>
        old?.map((r) => (r.id === updated.id ? updated : r))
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
      qc.setQueryData<RecipeOut[]>(['recipes'], (old) =>
        old?.filter((r) => r.id !== id)
      )
      void qc.invalidateQueries({ queryKey: ['recipes', 'stats'] })
    },
    [qc]
  )

  const handleRecipeSaved = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['recipes'], exact: true })
    void qc.invalidateQueries({ queryKey: ['recipes', 'detail'] })
    void qc.invalidateQueries({ queryKey: ['recipes', 'stats'] })
    void qc.invalidateQueries({ queryKey: ['recipes', 'mine'] })
    void qc.invalidateQueries({ queryKey: ['recipes', 'semantic-search'] })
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
      const safeUrl = safeHttpUrl(sourceUrl)
      if (safeUrl) window.open(safeUrl, '_blank', 'noopener,noreferrer')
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
              recipesError={recipesError}
              onRetryRecipes={handleRetryRecipes}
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
