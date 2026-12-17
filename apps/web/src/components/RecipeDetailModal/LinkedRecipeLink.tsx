import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { IngredientLinkKind } from '@carrot/shared/types'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'
import UnresolvedLinkMenu from './UnresolvedLinkMenu'

interface LinkedRecipeLinkProps {
  url: string
  kind?: IngredientLinkKind | null
  recipeId: string | null | undefined
  parentRecipeId?: string
  onOpenRecipe?: (id: string) => void
  className: string
  children: ReactNode
}

// A resolved link opens the imported recipe in-app; an unresolved one offers import or the source page; an external one is a plain link.
const LinkedRecipeLink = ({
  url,
  kind,
  recipeId,
  parentRecipeId,
  onOpenRecipe,
  className,
  children,
}: LinkedRecipeLinkProps) => {
  const { t } = useTranslation()
  const isExternal = kind === 'external'

  if (recipeId && onOpenRecipe && !isExternal)
    return (
      <button
        type="button"
        onClick={() => onOpenRecipe(recipeId)}
        className={className}
      >
        {children}
      </button>
    )

  const safeUrl = safeHttpUrl(url)
  if (!safeUrl) return <span className={className}>{children}</span>

  if (parentRecipeId && !isExternal)
    return (
      <UnresolvedLinkMenu
        url={safeUrl}
        parentRecipeId={parentRecipeId}
        onOpenRecipe={onOpenRecipe}
        className={className}
      >
        {children}
      </UnresolvedLinkMenu>
    )

  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {children}
      <span className="sr-only"> ({t('a11y.opensInNewTab')})</span>
    </a>
  )
}

export default LinkedRecipeLink
