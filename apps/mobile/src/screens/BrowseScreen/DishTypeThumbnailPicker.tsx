import { memo, useCallback, useDeferredValue, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { foldForSearch } from '@carrot/shared/utils/searchFold'
import { EMPTY_FILTERS, matchesFilters, taxonomyLabel, tileRecipeFor, type DishType } from '@carrot/shared/taxonomy'
import { SelectionDrawer, SelectionRow, useDrawerSearch, type DrawerSection } from '../../components/SelectionDrawer'

interface DishTypeThumbnailPickerProps {
  dishType: DishType | null
  recipes: RecipeOut[]
  overrides: Record<string, string>
  onSelect: (dishType: DishType, recipeId: string) => void
  onDismiss: () => void
}

const getRecipeKey = (recipe: RecipeOut) => recipe.id

const DishTypeThumbnailPicker = ({
  dishType,
  recipes,
  overrides,
  onSelect,
  onDismiss,
}: DishTypeThumbnailPickerProps) => {
  const { t } = useTranslation()
  const { query, setQuery } = useDrawerSearch()
  const deferredQuery = useDeferredValue(query)

  const currentRecipeId = useMemo(
    () => (dishType ? (tileRecipeFor(recipes, dishType, overrides[dishType])?.id ?? null) : null),
    [recipes, dishType, overrides],
  )

  const sections = useMemo<DrawerSection<RecipeOut>[]>(() => {
    if (!dishType) return []

    const filter = { ...EMPTY_FILTERS, dishType }
    const needle = foldForSearch(deferredQuery.trim())
    const withThumbnail = recipes.filter(
      (recipe) => recipe.thumbnail_url && (!needle || foldForSearch(recipe.title).includes(needle)),
    )
    const byTitle = (a: RecipeOut, b: RecipeOut) => a.title.localeCompare(b.title)
    const ofDishType = withThumbnail.filter((recipe) => matchesFilters(recipe, filter)).sort(byTitle)
    const other = withThumbnail.filter((recipe) => !matchesFilters(recipe, filter)).sort(byTitle)

    return [
      { key: 'dishType', title: taxonomyLabel(t, 'dishType', dishType), data: ofDishType },
      { key: 'other', title: t('browse.otherRecipes'), data: other },
    ].filter((section) => section.data.length > 0)
  }, [recipes, dishType, deferredQuery, t])

  const handleSelect = useCallback(
    (recipeId: string) => {
      if (dishType) onSelect(dishType, recipeId)
    },
    [dishType, onSelect],
  )

  const renderItem = useCallback(
    (recipe: RecipeOut) => (
      <SelectionRow
        id={recipe.id}
        title={recipe.title}
        thumbnailUrl={recipe.thumbnail_url}
        selected={recipe.id === currentRecipeId}
        onToggle={handleSelect}
      />
    ),
    [currentRecipeId, handleSelect],
  )

  const search = useMemo(
    () => ({ value: query, onChange: setQuery, placeholder: t('relatedRecipes.searchPlaceholder') }),
    [query, setQuery, t],
  )

  return (
    <SelectionDrawer<RecipeOut>
      visible={dishType !== null}
      onDismiss={onDismiss}
      title={t('browse.changeThumbnailTitle')}
      subtitle={dishType ? taxonomyLabel(t, 'dishType', dishType) : undefined}
      search={search}
      sections={sections}
      renderItem={renderItem}
      keyExtractor={getRecipeKey}
      emptyLabel={t('relatedRecipes.noMatches')}
    />
  )
}

export default memo(DishTypeThumbnailPicker)
