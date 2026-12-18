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
  const {
    isLoading,
    personal,
    household,
    avoided,
    summaryLabel,
    checksQueued,
    savePersonal,
    saveHousehold,
  } = useAllergenSettings(onPreferencesChange)

  return (
    <Routes>
      <Route
        index
        element={
          <DesktopHome
            stats={stats}
            preferences={preferences}
            allergens={avoided}
            scopeLabel={summaryLabel}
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
            personal={personal}
            household={household}
            isLoading={isLoading}
            checksQueued={checksQueued}
            recheckStatus={allergenRecheckStatus}
            onSavePersonal={savePersonal}
            onSaveHousehold={saveHousehold}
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
