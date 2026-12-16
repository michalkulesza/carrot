import { useDismissRecipeIssue } from '@carrot/shared/hooks/useRecipes'
import type { RecipeOut } from '@carrot/shared/types'
import AllergenStatusNotice from './AllergenStatusNotice'
import RecipeIssueBanner from './RecipeIssueBanner'

interface RecipeNoticesProps {
  recipe: RecipeOut
  error: string | null
  spacingClassName?: string
  hideAllergenNotice?: boolean
}

const RecipeNotices = ({
  recipe,
  error,
  spacingClassName = '',
  hideAllergenNotice = false,
}: RecipeNoticesProps) => {
  const dismissIssue = useDismissRecipeIssue()

  const allergenNoticeShown =
    recipe.allergen_status === 'uncertain' ||
    recipe.allergen_status === 'checking'

  return (
    <>
      <RecipeIssueBanner
        key={recipe.id}
        issueCodes={recipe.issue_codes ?? []}
        sourceUrl={recipe.source_url}
        onDismiss={(issueCode) =>
          dismissIssue
            .mutateAsync({ id: recipe.id, issueCode })
            .then(() => undefined)
        }
      />
      {!hideAllergenNotice && allergenNoticeShown && (
        <div className={spacingClassName}>
          <AllergenStatusNotice
            recipeId={recipe.id}
            checking={recipe.allergen_status === 'checking'}
          />
        </div>
      )}
      {error && (
        <div
          role="alert"
          className={`bg-danger-tint text-danger-ink rounded-lg p-3 text-sm ${spacingClassName}`}
        >
          {error}
        </div>
      )}
    </>
  )
}

export default RecipeNotices
