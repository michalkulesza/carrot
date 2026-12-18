import { useCallback, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import { useMyRecipes } from '@carrot/shared/hooks/useRecipes'
import RegionErrorFallback from '../../components/RegionErrorFallback'
import SkeletonRegion from '../../components/Skeleton/SkeletonRegion'
import { FOCUS_RING } from '../../utils/focusRing'
import MyRecipeRow from './MyRecipeRow'
import MyRecipeRowSkeleton from './MyRecipeRowSkeleton'
import { useRouteNavigation } from '../../routing/useRouteNavigation'

interface MyRecipesSectionProps {
  households: HouseholdOut[]
  activeHouseholdId: string | null
  /** List every recipe without the heading or the show-more toggle (the My recipes sub-page). */
  showAll?: boolean
}

const DEFAULT_VISIBLE_COUNT = 2
/** Placeholder rows: as many as the section shows, a longer list on the My recipes page. */
const SKELETON_ROWS_SECTION = 2
const SKELETON_ROWS_PAGE = 5

const MyRecipesSection = ({
  households,
  activeHouseholdId,
  showAll = false,
}: MyRecipesSectionProps) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const { data: myRecipes = [], isLoading, isError, refetch } = useMyRecipes()
  const { openRecipe } = useRouteNavigation()
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const sectionRef = useRef<HTMLElement>(null)

  const invalidateMyRecipes = useCallback(
    () => qc.invalidateQueries({ queryKey: ['recipes', 'mine'] }),
    [qc]
  )

  const handleView = useCallback((id: string) => openRecipe(id), [openRecipe])

  const handleDeleted = useCallback(
    (id: string) => {
      qc.setQueryData<RecipeOut[]>(['recipes', 'mine'], (old = []) =>
        old.filter((r) => r.id !== id)
      )
      invalidateMyRecipes()
      // The deleted row held focus; park it on the section so keyboard users keep their place.
      requestAnimationFrame(() => sectionRef.current?.focus())
    },
    [qc, invalidateMyRecipes]
  )

  const handleRetry = useCallback(() => void refetch(), [refetch])
  const handleToggleExpanded = useCallback(() => setExpanded((v) => !v), [])
  const hasMoreThanDefault =
    !showAll && myRecipes.length > DEFAULT_VISIBLE_COUNT
  const visibleRecipes =
    expanded || showAll ? myRecipes : myRecipes.slice(0, DEFAULT_VISIBLE_COUNT)

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      className="flex flex-col gap-3 focus:outline-none"
    >
      {!showAll && (
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
          {t('settings.myRecipes')}
        </h2>
      )}

      {isLoading ? (
        <SkeletonRegion className="flex flex-col gap-2">
          {Array.from(
            { length: showAll ? SKELETON_ROWS_PAGE : SKELETON_ROWS_SECTION },
            (_, index) => (
              <MyRecipeRowSkeleton key={index} />
            )
          )}
        </SkeletonRegion>
      ) : isError && myRecipes.length === 0 ? (
        <RegionErrorFallback onRetry={handleRetry} />
      ) : myRecipes.length === 0 ? (
        <p className="text-sm text-ink-tertiary">
          {t('settings.myRecipesEmpty')}
        </p>
      ) : (
        <>
          <ul
            id={listId}
            className={`flex flex-col gap-2 ${expanded && !showAll ? 'max-h-96 overflow-y-auto pr-1' : ''}`}
          >
            {visibleRecipes.map((recipe: RecipeOut) => (
              <MyRecipeRow
                key={recipe.id}
                recipe={recipe}
                households={households}
                activeHouseholdId={activeHouseholdId}
                onView={handleView}
                onDeleted={handleDeleted}
              />
            ))}
          </ul>

          {hasMoreThanDefault && (
            <button
              type="button"
              onClick={handleToggleExpanded}
              aria-expanded={expanded}
              aria-controls={listId}
              className={`self-start cursor-pointer rounded-md text-sm font-medium text-action-ink hover:underline ${FOCUS_RING}`}
            >
              {expanded ? t('common.showLess') : t('common.showMore')}
            </button>
          )}
        </>
      )}
    </section>
  )
}

export default MyRecipesSection
