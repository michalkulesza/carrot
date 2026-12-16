import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { RecipeOut } from '@carrot/shared/types'
import { getIngredientQuantityCount } from '@carrot/shared/utils/ingredientUtils'
import {
  getVariantIngredients,
  resolveUnitMode,
} from '@carrot/shared/utils/unitConversions'
import { formatIngredientParts } from '../../../utils/ingredientDisplay'

interface PreviewIngredientsProps {
  recipe: RecipeOut
  onOpenFull: () => void
}

const COUNTED_UNITS = ['cl', 'piece', 'sprig', 'leaf', 'sheet']

const PreviewIngredients = ({
  recipe,
  onOpenFull,
}: PreviewIngredientsProps) => {
  const { t } = useTranslation()
  const { preferences } = usePreferences()
  const mode = resolveUnitMode(preferences?.unit_system, false)

  const lines = useMemo(() => {
    const translateUnit = (unit: string, qty: string) =>
      t(`units.${unit}`, {
        count:
          COUNTED_UNITS.includes(unit) && qty
            ? getIngredientQuantityCount(qty)
            : 1,
        defaultValue: unit,
      })

    return recipe.components.flatMap((component, componentIndex) =>
      getVariantIngredients(component, mode).map((ingredient, index) => ({
        key: `${componentIndex}-${index}`,
        ...formatIngredientParts(ingredient, translateUnit),
      }))
    )
  }, [mode, recipe.components, t])

  return (
    <section className="flex flex-col gap-1.5 rounded-popup border border-line bg-surface-raised px-4 py-3.5">
      <div className="flex items-center">
        <h3 className="text-base font-[750] text-ink">
          {t('preview.ingredients')}
        </h3>
        <span className="flex-1" />
        <button
          type="button"
          onClick={onOpenFull}
          className="cursor-pointer rounded-md px-1 text-[13px] font-[650] text-action-ink transition-colors hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
        >
          {t('preview.openFull')} <span aria-hidden="true">→</span>
        </button>
      </div>
      <ul className="grid grid-cols-2 gap-x-5">
        {lines.map((line) => (
          <li
            key={line.key}
            className="flex gap-2 border-t border-line py-2 text-[13.5px] text-ink"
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
