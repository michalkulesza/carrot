import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { getIngredientQuantityCount } from '@carrot/shared/utils/ingredientUtils'
import { hasIngredientConversions } from '@carrot/shared/utils/unitConversions'
import { FOCUS_RING } from '../../utils/focusRing'
import {
  buildIngredientRailRows,
  resolveRailTargets,
  scrollBehavior,
} from './helpers'
import ConversionLegend from './ConversionLegend'
import ConversionMarker from './ConversionMarker'

const RAIL_ROW_H = 34
const RAIL_VISIBLE_ROWS = 5
const RAIL_HEIGHT = RAIL_ROW_H * RAIL_VISIBLE_ROWS
const FADE_MASK =
  'linear-gradient(to bottom, transparent, black 26px, black calc(100% - 26px), transparent)'

interface CookIngredientRailProps {
  recipe: RecipeOut
  /** The step cook mode is on; the rail scrolls to that step's ingredients. */
  index: number
  unitSystem: string
  showOriginal: boolean
  servingScale: number
  visible: boolean
}

/** The ingredient list under the step, scrolled to the ingredients of the current step. */
const CookIngredientRail = ({
  recipe,
  index,
  unitSystem,
  showOriginal,
  servingScale,
  visible,
}: CookIngredientRailProps) => {
  const { t } = useTranslation()
  const railRef = useRef<HTMLDivElement>(null)
  const railRows = useMemo(
    () =>
      buildIngredientRailRows(
        recipe.components,
        unitSystem,
        showOriginal,
        servingScale,
        (unit, qty) =>
          t(`units.${unit}`, {
            count:
              ['cl', 'piece', 'sprig', 'leaf', 'sheet'].includes(unit) && qty
                ? getIngredientQuantityCount(qty)
                : 1,
            defaultValue: unit,
          })
      ),
    [recipe.components, unitSystem, showOriginal, servingScale, t]
  )
  const railTargets = useMemo(
    () => resolveRailTargets(recipe.components),
    [recipe.components]
  )
  const showLegend =
    !showOriginal && hasIngredientConversions(recipe.components, unitSystem)

  useEffect(() => {
    const target = railTargets[index] ?? 0
    const container = railRef.current
    if (!container || railRows.length === 0) return
    const centeredTop = target * RAIL_ROW_H - RAIL_HEIGHT / 2 + RAIL_ROW_H / 2
    container.scrollTo({
      top: Math.max(0, centeredTop),
      behavior: scrollBehavior(),
    })
  }, [index, railTargets, railRows.length, visible])

  if (!visible) return null

  return (
    <>
      {showLegend && (
        <ConversionLegend unitSystem={unitSystem} className="mt-6 -mb-3" />
      )}
      {railRows.length > 0 && (
        <div
          ref={railRef}
          role="region"
          aria-label={t('cookMode.ingredients')}
          // Scrollable region must be keyboard-focusable so it can be scrolled without a mouse.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className={`relative mt-6 mb-3 w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line-strong/40 px-3.5 ${FOCUS_RING}`}
          style={{
            height: RAIL_HEIGHT,
            maskImage: FADE_MASK,
            WebkitMaskImage: FADE_MASK,
          }}
        >
          <ul>
            {railRows.map((row) =>
              row.kind === 'header' ? (
                <li
                  key={row.key}
                  className="flex items-center truncate text-xs font-semibold uppercase tracking-wide text-ink-secondary"
                  style={{ height: RAIL_ROW_H }}
                >
                  {row.text}
                </li>
              ) : (
                <li
                  key={row.key}
                  className="flex items-center truncate text-body text-ink"
                  style={{ height: RAIL_ROW_H }}
                >
                  {row.conversion ? (
                    <>
                      <ConversionMarker
                        conversion={row.conversion}
                        unitSystem={unitSystem}
                        showOriginal={showOriginal}
                        servingScale={servingScale}
                        amount={row.amount}
                        name={row.name}
                        className="shrink-0"
                      />
                      <span className="ml-1.5 truncate">{row.name}</span>
                    </>
                  ) : (
                    row.text
                  )}
                </li>
              )
            )}
          </ul>
        </div>
      )}
    </>
  )
}

export default CookIngredientRail
