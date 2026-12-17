import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../utils/focusRing'
import type { SaveComponent } from '@carrot/shared/types'
import { AddRowButton, CloseGlyph, GripIcon } from './EditControls'
import { useRowKeys } from './useRowKeys'

interface EditStepsProps {
  component: SaveComponent
  componentIndex: number
  onChange: (ci: number, si: number, value: string) => void
  onAdd: (ci: number) => void
  onRemove: (ci: number, si: number) => void
}

const REMOVE_BUTTON = `flex shrink-0 items-center justify-center rounded-lg text-ink-tertiary hover:bg-danger-tint hover:text-danger-ink ${FOCUS_RING}`

const StepCard = ({
  index,
  value,
  onChange,
  onRemove,
}: {
  index: number
  value: string
  onChange: (value: string) => void
  onRemove: () => void
}) => {
  const { t } = useTranslation()
  const number = index + 1
  const text = (
    <textarea
      value={value}
      onChange={(event) => onChange(event.target.value)}
      rows={Math.max(2, Math.ceil(value.length / 34))}
      placeholder={t('recipes.stepPlaceholder')}
      aria-label={t('recipes.stepLabel', { n: number })}
      className={`w-full resize-none rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-input leading-normal text-ink hover:bg-surface-card focus:bg-surface-raised ${FIELD_FOCUS_RING} lg:-my-0.75 lg:flex-1 lg:px-2 lg:py-0.75 lg:text-body lg:leading-[1.55]`}
    />
  )
  const badge = (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-control text-meta font-extrabold text-ink-body">
      {number}
    </span>
  )

  return (
    <div className="rounded-control border border-line bg-surface-raised p-3 hover:border-line-strong lg:flex lg:items-start lg:gap-3 lg:py-3 lg:pl-2 lg:pr-2.5">
      <div className="flex items-center gap-2.5 lg:hidden">
        <GripIcon />
        {badge}
        <span className="flex-1 text-meta font-bold text-ink-tertiary">
          {t('recipes.stepLabel', { n: number })}
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('a11y.recipe.removeStepN', { n: number })}
          className={`-my-1.5 h-11 w-11 ${REMOVE_BUTTON}`}
        >
          <CloseGlyph size={15} />
        </button>
      </div>
      <div className="mt-2 lg:mt-0 lg:contents">
        <GripIcon className="hidden lg:mt-1.5 lg:block" />
        <span className="hidden lg:block">{badge}</span>
        {text}
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('a11y.recipe.removeStepN', { n: number })}
          className={`hidden h-7.5 w-7.5 lg:flex ${REMOVE_BUTTON}`}
        >
          <CloseGlyph size={14} />
        </button>
      </div>
    </div>
  )
}

const EditSteps = ({
  component,
  componentIndex,
  onChange,
  onAdd,
  onRemove,
}: EditStepsProps) => {
  const { t } = useTranslation()
  const addRef = useRef<HTMLButtonElement>(null)
  const { keys, removeKey } = useRowKeys(component.steps.length)

  return (
    <div className="flex flex-col gap-2.5">
      {component.steps.map((step, index) => (
        <StepCard
          key={keys[index]}
          index={index}
          value={step}
          onChange={(value) => onChange(componentIndex, index, value)}
          onRemove={() => {
            // The card (and the focused button in it) is about to unmount.
            addRef.current?.focus()
            removeKey(index)
            onRemove(componentIndex, index)
          }}
        />
      ))}
      <AddRowButton
        buttonRef={addRef}
        onClick={() => onAdd(componentIndex)}
        className="h-12 lg:h-11"
      >
        + {t('recipes.addStep')}
      </AddRowButton>
    </div>
  )
}

export default EditSteps
