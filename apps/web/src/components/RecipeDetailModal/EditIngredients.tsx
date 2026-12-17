import { AnimatePresence } from 'framer-motion'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SaveComponent } from '@carrot/shared/types'
import { isAllergenUnchecked } from '@carrot/shared/utils/allergenKeys'
import { UNITS } from '../../api/client'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../utils/focusRing'
import {
  parseIngredient,
  serializeIngredient,
  type StructuredIngredient,
} from './helpers'
import MenuSelect, { type MenuSelectOption } from '../ContextMenu/MenuSelect'
import AllergenCheckingSpinner from './AllergenCheckingSpinner'
import { AddRowButton, CloseGlyph, GripIcon } from './EditControls'
import { useRowKeys } from './useRowKeys'

interface EditIngredientsProps {
  component: SaveComponent
  componentIndex: number
  textMode: boolean
  allergenChecking: boolean
  onChange: (ci: number, ii: number, value: string) => void
  onAdd: (ci: number) => void
  onRemove: (ci: number, ii: number) => void
  onReplaceAll: (ci: number, lines: string[]) => void
}

const CELL = `h-11 min-w-0 rounded-field border border-input-border bg-surface-raised text-ink ${FIELD_FOCUS_RING} lg:h-9.5 lg:rounded-lg`

const UNIT_OPTIONS: MenuSelectOption[] = [
  { id: '', label: '—' },
  ...UNITS.map((unit) => ({ id: unit, label: unit })),
]

const IngredientRow = ({
  number,
  value,
  checking,
  onChange,
  onRemove,
}: {
  number: number
  value: string
  checking: boolean
  onChange: (value: string) => void
  onRemove: () => void
}) => {
  const { t } = useTranslation()
  const [parts, setParts] = useState<StructuredIngredient>(() =>
    parseIngredient(value)
  )

  // Local parts keep half-typed input (e.g. "1 ") from being normalised away;
  // external changes (removals, pasted text) still win.
  const [prevValue, setPrevValue] = useState(value)
  if (value !== prevValue) {
    setPrevValue(value)
    if (serializeIngredient(parts) !== value) setParts(parseIngredient(value))
  }

  const update = (field: keyof StructuredIngredient, next: string) => {
    const nextParts = { ...parts, [field]: next }
    setParts(nextParts)
    onChange(serializeIngredient(nextParts))
  }

  return (
    <div className="grid grid-cols-[12px_52px_72px_minmax(0,1fr)_32px] items-center gap-1.5 lg:grid-cols-[20px_64px_104px_minmax(0,1fr)_32px] lg:gap-2">
      <GripIcon className="mx-auto" />
      <input
        value={parts.qty}
        onChange={(event) => update('qty', event.target.value)}
        placeholder="—"
        aria-label={t('a11y.recipe.ingredientField', {
          field: t('units.qtyLabel'),
          n: number,
        })}
        className={`${CELL} px-1.5 text-center text-input font-extrabold lg:px-2.5 lg:text-body`}
      />
      <MenuSelect
        label={t('a11y.recipe.ingredientField', {
          field: t('units.unitLabel'),
          n: number,
        })}
        value={parts.unit}
        options={UNIT_OPTIONS}
        variant="bare"
        minMenuWidth={96}
        className={`${CELL} flex cursor-pointer items-center justify-between gap-0.5 px-1.5 text-left text-body font-bold transition-colors hover:bg-control motion-reduce:transition-none lg:px-2 lg:text-sm ${
          parts.unit ? '' : 'text-ink-tertiary'
        }`}
        onChange={(unit) => update('unit', unit)}
      />
      <div className="relative min-w-0">
        <input
          value={parts.name}
          onChange={(event) => update('name', event.target.value)}
          placeholder={t('recipes.ingredientPlaceholder')}
          aria-label={t('a11y.recipe.ingredientField', {
            field: t('recipes.ingredientPlaceholder'),
            n: number,
          })}
          className={`${CELL} w-full px-2.5 text-input lg:px-3 lg:text-body`}
        />
        <div className="absolute top-1/2 right-2 -translate-y-1/2">
          <AnimatePresence initial={false}>
            {checking && <AllergenCheckingSpinner key="checking" />}
          </AnimatePresence>
        </div>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('a11y.recipe.removeIngredient', { n: number })}
        className={`flex h-11 w-8 items-center justify-center rounded-lg text-ink-tertiary hover:bg-danger-tint hover:text-danger-ink lg:h-8 ${FOCUS_RING}`}
      >
        <CloseGlyph size={14} />
      </button>
    </div>
  )
}

const PasteArea = ({
  initial,
  onLines,
}: {
  initial: string[]
  onLines: (lines: string[]) => void
}) => {
  const { t } = useTranslation()
  const [raw, setRaw] = useState(() => initial.join('\n'))

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={raw}
        onChange={(event) => {
          setRaw(event.target.value)
          onLines(
            event.target.value
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) => serializeIngredient(parseIngredient(line)))
          )
        }}
        aria-label={t('recipes.sectionIngredients')}
        className={`min-h-90 w-full resize-none rounded-xl border border-input-border px-3.5 py-3 text-input leading-[1.65] text-ink ${FIELD_FOCUS_RING} lg:min-h-85 lg:resize-y lg:px-4 lg:py-3.5 lg:text-body lg:leading-[1.7]`}
      />
      <span className="text-meta font-semibold text-ink-tertiary">
        {t('recipes.pasteTextHint')}
      </span>
    </div>
  )
}

const EditIngredients = ({
  component,
  componentIndex,
  textMode,
  allergenChecking,
  onChange,
  onAdd,
  onRemove,
  onReplaceAll,
}: EditIngredientsProps) => {
  const { t } = useTranslation()
  const addRef = useRef<HTMLButtonElement>(null)
  const { keys, removeKey } = useRowKeys(component.ingredients.length)

  if (textMode) {
    return (
      <PasteArea
        initial={component.ingredients}
        onLines={(lines) => onReplaceAll(componentIndex, lines)}
      />
    )
  }

  return (
    <div className="flex flex-col gap-2 lg:gap-1.5">
      {component.ingredients.map((ingredient, index) => (
        <IngredientRow
          key={keys[index]}
          value={ingredient}
          checking={
            allergenChecking &&
            isAllergenUnchecked(component.ingredient_flags?.[index])
          }
          onChange={(value) => onChange(componentIndex, index, value)}
          number={index + 1}
          onRemove={() => {
            // The row (and the focused button in it) is about to unmount.
            addRef.current?.focus()
            removeKey(index)
            onRemove(componentIndex, index)
          }}
        />
      ))}
      <AddRowButton
        buttonRef={addRef}
        onClick={() => onAdd(componentIndex)}
        className="h-12 lg:ml-7 lg:mr-10 lg:h-10 lg:rounded-field"
      >
        + {t('recipes.addIngredient')}
      </AddRowButton>
    </div>
  )
}

export default EditIngredients
