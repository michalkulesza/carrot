import { Fragment } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { InsightTip } from '@carrot/shared/types'
import RecipeLink from './RecipeLink'
import { resolveTipValues } from './insightsView'

interface TipCardProps {
  tip: InsightTip
  onOpenRecipe: (id: string) => void
}

const TipCard = ({ tip, onOpenRecipe }: TipCardProps) => {
  const { t } = useTranslation()
  const values = resolveTipValues(tip.values, (group, slug) =>
    t(`taxonomy.${group}.${slug}`, { defaultValue: slug })
  )
  const recipeLinks = tip.recipes.map((recipe) => (
    <RecipeLink
      key={recipe.id}
      title={recipe.title}
      onOpen={() => onOpenRecipe(recipe.id)}
    />
  ))
  const recipeList = recipeLinks.map((link, index) => (
    <Fragment key={link.key}>
      {index > 0 && ', '}
      {link}
    </Fragment>
  ))

  return (
    <div className="flex gap-2.5 rounded-xl bg-action-tint p-3 text-[13px] leading-snug text-action-tint-ink">
      <span aria-hidden="true">💡</span>
      <p>
        <Trans
          i18nKey={`mealPlan.panel.tip.${tip.key}`}
          values={values}
          components={{ recipes: <>{recipeList}</> }}
        />
      </p>
    </div>
  )
}

export default TipCard
