import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import RegionErrorBoundary from '../../components/RegionErrorBoundary'
import RegionErrorFallback from '../../components/RegionErrorFallback'
import type { ImportActions } from '../../components/Sidebar/ActivityCards/ImportsCard'
import EmptyLibraryCard from './EmptyLibraryCard'
import HomeHeader from './HomeHeader'
import HomeImports from './Imports/HomeImports'
import IdeasSection from './Ideas/IdeasSection'
import SearchLauncher from './SearchLauncher'
import ShoppingCard from './Shopping/ShoppingCard'
import TonightSection from './Tonight/TonightSection'
import WeekCard from './Week/WeekCard'
import { useHomeWeek } from './useHomeWeek'

interface HomePageProps {
  recipes: RecipeOut[]
  recipesLoading: boolean
  recipesError: boolean
  onRetryRecipes: () => void
  imports: ImportActions
}

const HomePage = ({
  recipes,
  recipesLoading,
  recipesError,
  onRetryRecipes,
  imports,
}: HomePageProps) => {
  const { i18n } = useTranslation()
  const week = useHomeWeek()
  const hasNoRecipes = !recipesLoading && recipes.length === 0

  return (
    <div className="mx-auto flex max-w-page flex-col gap-4 px-4.5 pb-10 pt-6 text-ink">
      <HomeHeader todayIso={week.todayIso} />
      <SearchLauncher />
      <RegionErrorBoundary region="home">
        <TonightSection weekStartDay={week.weekStartDay} />
      </RegionErrorBoundary>
      <RegionErrorBoundary region="home">
        <HomeImports imports={imports} />
      </RegionErrorBoundary>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
        <div className="flex min-w-0 flex-col lg:flex-[1.6]">
          <RegionErrorBoundary region="home">
            <WeekCard week={week} locale={i18n.language} />
          </RegionErrorBoundary>
        </div>
        <div className="flex min-w-0 flex-col lg:flex-1">
          <RegionErrorBoundary region="home">
            <ShoppingCard week={week} locale={i18n.language} />
          </RegionErrorBoundary>
        </div>
      </div>
      <RegionErrorBoundary region="home">
        {recipesError ? (
          <RegionErrorFallback onRetry={onRetryRecipes} />
        ) : hasNoRecipes ? (
          <EmptyLibraryCard />
        ) : (
          <IdeasSection
            week={week}
            recipes={recipes}
            recipesLoading={recipesLoading}
            locale={i18n.language}
          />
        )}
      </RegionErrorBoundary>
    </div>
  )
}

export default HomePage
