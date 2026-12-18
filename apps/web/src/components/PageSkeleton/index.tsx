import type { ReactNode } from 'react'
import HomePageSkeleton from '../../pages/HomePage/HomePageSkeleton'
import MealPlanPageSkeleton from '../../pages/MealPlanPage/MealPlanPageSkeleton'
import RecipesPageSkeleton from '../../pages/RecipesPage/RecipesPageSkeleton'
import SettingsPageSkeleton from '../../pages/SettingsPage/SettingsPageSkeleton'
import ShoppingListPageSkeleton from '../../pages/ShoppingListPage/ShoppingListPageSkeleton'
import Skeleton from '../Skeleton'
import SkeletonRegion from '../Skeleton/SkeletonRegion'

interface PageSkeletonProps {
  pathname: string
}

const getSection = (pathname: string) => pathname.split('/')[1] ?? ''

/** Unknown routes: a neutral page header and body. */
const NeutralPageSkeleton = () => (
  <div className="flex flex-col gap-4 p-4 md:p-6">
    <Skeleton className="h-8 w-48 rounded-lg" />
    <Skeleton className="h-40 w-full rounded-xl" />
  </div>
)

const renderSkeleton = (pathname: string): ReactNode => {
  switch (getSection(pathname)) {
    case '':
      return <HomePageSkeleton />
    case 'recipes':
    case 'recipe':
    case 'r':
      return <RecipesPageSkeleton />
    case 'plan':
      return <MealPlanPageSkeleton />
    case 'shopping':
      return <ShoppingListPageSkeleton />
    case 'settings':
      return <SettingsPageSkeleton pathname={pathname} />
    default:
      return <NeutralPageSkeleton />
  }
}

/** The page-shaped placeholder for a route, wrapped in the one loading region. */
const PageSkeleton = ({ pathname }: PageSkeletonProps) => (
  <SkeletonRegion>{renderSkeleton(pathname)}</SkeletonRegion>
)

export default PageSkeleton
