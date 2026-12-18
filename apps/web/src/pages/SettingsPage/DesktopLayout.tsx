import { Navigate, Route, Routes } from 'react-router-dom'
import type { SettingsPageProps } from './PhoneLayout'
import AllergiesPage from './desktop/AllergiesPage'
import CategoriesPage from './desktop/CategoriesPage'
import DesktopHome from './desktop/DesktopHome'
import HouseholdPage from './desktop/HouseholdPage'
import MyRecipesPage from './desktop/MyRecipesPage'
import { useAllergenSettings } from './useAllergenSettings'

/** Desktop Settings: the main page plus its sub-pages (household, allergies, categories, my recipes). */
const DesktopLayout = ({
  stats,
  allergenRecheckStatus,
  onStatsRefresh,
  preferences,
  onPreferencesChange,
}: SettingsPageProps) => {
  const { allergens, scopeLabel, isLoading, checksQueued, saveAllergens } =
    useAllergenSettings(preferences, onPreferencesChange)

  return (
    <Routes>
      <Route
        index
        element={
          <DesktopHome
            stats={stats}
            preferences={preferences}
            allergens={allergens}
            scopeLabel={scopeLabel}
            allergensLoading={isLoading}
            onStatsRefresh={onStatsRefresh}
          />
        }
      />
      <Route path="household/:id" element={<HouseholdPage />} />
      <Route
        path="allergies"
        element={
          <AllergiesPage
            allergens={allergens}
            isLoading={isLoading}
            checksQueued={checksQueued}
            recheckStatus={allergenRecheckStatus}
            onSave={saveAllergens}
          />
        }
      />
      <Route path="categories" element={<CategoriesPage />} />
      <Route path="my-recipes" element={<MyRecipesPage />} />
      <Route path="*" element={<Navigate to="/settings" replace />} />
    </Routes>
  )
}

export default DesktopLayout
