import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { RecipeOut } from '@carrot/shared/types'
import { translateUnit } from '@carrot/shared/utils/translateUnit'
import {
  getVariantIngredients,
  resolveUnitMode,
} from '@carrot/shared/utils/unitConversions'
import { formatIngredientParts } from '../../../utils/ingredientDisplay'

interface PreviewIngredientsProps {
  recipe: RecipeOut
  onOpenFull: () => void
}

const PreviewIngredients = ({
  recipe,
  onOpenFull,
}: PreviewIngredientsProps) => {
  const { t } = useTranslation()
  const { preferences } = usePreferences()
  const mode = resolveUnitMode(preferences?.unit_system, false)

  const lines = useMemo(() => {
    const unitLabel = (unit: string, qty: string) => translateUnit(t, unit, qty)

    return recipe.components.flatMap((component, componentIndex) =>
      getVariantIngredients(component, mode).map((ingredient, index) => ({
        key: `${componentIndex}-${index}`,
        ...formatIngredientParts(ingredient, unitLabel),
      }))
    )
  }, [mode, recipe.components, t])

  return (
    <section className="flex flex-col gap-1.5 rounded-popup border border-line bg-surface-raised px-4 py-3.5">
      <div className="flex items-center">
        <h3 className="text-body font-bold text-ink">
          {t('preview.ingredients')}
        </h3>
        <span className="flex-1" />
        <button
          type="button"
          onClick={onOpenFull}
          className="cursor-pointer rounded-md px-1 text-meta font-semibold text-action-ink transition-colors hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
        >
          {t('preview.openFull')} <span aria-hidden="true">→</span>
        </button>
      </div>
      <ul className="grid grid-cols-2 gap-x-5">
        {lines.map((line) => (
          <li
            key={line.key}
            className="flex gap-2 border-t border-line py-2 text-meta text-ink"
          >
            {line.amount && (
              <b className="min-w-12 font-bold text-action-ink">
                {line.amount}
              </b>
            )}
            <span className="min-w-0">{line.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default PreviewIngredients
