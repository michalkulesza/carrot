import { useTranslation } from 'react-i18next'
import ContextMenuIcon from '../../../ContextMenu/ContextMenuIcon'

interface SelectCheckboxProps {
  checked: boolean
  title: string
  onToggle: () => void
  className?: string
}

const BOX_CLASS =
  'flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border-[1.5px] transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

// Keep Space/Enter from reaching the row's own key handler. Everything else (notably Escape, which the
// bulk bar and preview listen for on window) must still bubble, or Escape does nothing while this has focus.
const stopActivationKeys = (e: React.KeyboardEvent) => {
  if (e.key === ' ' || e.key === 'Enter') e.stopPropagation()
}

// 24px checkbox (2.5.8) from the M2 design: dark filled with a check when selected, outlined otherwise.
const SelectCheckbox = ({
  checked,
  title,
  onToggle,
  className = '',
}: SelectCheckboxProps) => {
  const { t } = useTranslation()

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onToggle()
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={t('recipes.selectRecipe', { title })}
      onClick={handleClick}
      onKeyDown={stopActivationKeys}
      className={`${BOX_CLASS} ${
        checked
          ? 'border-fill-strong bg-fill-strong text-fill-strong-ink'
          : 'border-ink-placeholder bg-surface-raised hover:border-ink-secondary hover:bg-control'
      } ${className}`}
    >
      {checked && (
        <ContextMenuIcon
          path="M5 12.5l4.5 4.5L19 7"
          size={14}
          strokeWidth={2.5}
        />
      )}
    </button>
  )
}

export default SelectCheckbox
