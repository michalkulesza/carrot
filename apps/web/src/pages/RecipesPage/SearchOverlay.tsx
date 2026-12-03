import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import type { IngredientMatch } from './helpers'
import SearchResultItem from './SearchResultItem'
import PopupSurface from '../../components/PopupSurface'

interface SearchOverlayProps {
  titleMatches: RecipeOut[]
  ingredientMatches: IngredientMatch[]
  semanticMatches: RecipeOut[]
  isSemanticLoading: boolean
  onSelectRecipe: (recipe: RecipeOut) => void
}

const SearchOverlay = ({
  titleMatches,
  ingredientMatches,
  semanticMatches,
  isSemanticLoading,
  onSelectRecipe,
}: SearchOverlayProps) => {
  const { t } = useTranslation()
  const hasResults =
    titleMatches.length > 0 ||
    ingredientMatches.length > 0 ||
    semanticMatches.length > 0

  return (
    <PopupSurface className="absolute left-0 right-0 top-full z-40 bg-surface-raised rounded-xl shadow-xl border border-line overflow-hidden">
      <div className="max-h-[60vh] overflow-y-auto">
        {!hasResults && !isSemanticLoading ? (
          <p className="px-4 py-8 text-sm text-ink-tertiary text-center">
            {t('recipes.noResults')}
          </p>
        ) : hasResults ? (
          <>
            {titleMatches.length > 0 && (
              <>
                <div className="px-4 py-2 bg-surface-card border-b border-divider">
                  <span className="text-[11px] font-semibold text-ink-tertiary uppercase tracking-wide">
                    {t('recipes.sectionRecipes')}
                  </span>
                </div>
                {titleMatches.map((r) => (
                  <SearchResultItem
                    key={r.id}
                    recipe={r}
                    onClick={() => onSelectRecipe(r)}
                  />
                ))}
              </>
            )}
            {ingredientMatches.length > 0 && (
              <>
                <div className="px-4 py-2 bg-surface-card border-b border-divider">
                  <span className="text-[11px] font-semibold text-ink-tertiary uppercase tracking-wide">
                    {t('recipes.sectionIngredients')}
                  </span>
                </div>
                {ingredientMatches.map(({ recipe, matchedIngredient }) => (
                  <SearchResultItem
                    key={recipe.id}
                    recipe={recipe}
                    matchedIngredient={matchedIngredient}
                    onClick={() => onSelectRecipe(recipe)}
                  />
                ))}
              </>
            )}
            {semanticMatches.length > 0 && (
              <>
                <div className="px-4 py-2 bg-surface-card border-b border-divider">
                  <span className="text-[11px] font-semibold text-ink-tertiary uppercase tracking-wide">
                    {t('recipes.sectionSuggested')}
                  </span>
                </div>
                {semanticMatches.map((recipe) => (
                  <SearchResultItem
                    key={recipe.id}
                    recipe={recipe}
                    onClick={() => onSelectRecipe(recipe)}
                  />
                ))}
              </>
            )}
          </>
        ) : null}
        {isSemanticLoading && (
          <div
            className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-ink-tertiary"
            role="status"
          >
            <span className="h-4 w-4 rounded-full border-2 border-line-strong border-t-action animate-spin" />
            {t('recipes.semanticSearchLoading')}
          </div>
        )}
      </div>
    </PopupSurface>
  )
}

export default SearchOverlay
