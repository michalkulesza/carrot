import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { useHousehold } from '../../../context/useHousehold'
import type { ContextMenuAnchor } from '../../../components/ContextMenu/types'
import { anchoredStyle } from '../../../utils/anchoredPlacement'
import { buildCopyTitle } from '../RecipeActions/helpers'
import HouseholdSelect from './HouseholdSelect'
import { useDuplicateSubmit } from './useDuplicateDialog'
import {
  canSubmitDuplicate,
  placeDuplicateDialog,
  type DialogPosition,
} from './helpers'

export interface DuplicateRequest {
  recipe: RecipeOut
  anchor: ContextMenuAnchor
}

interface DuplicateRecipeDialogProps {
  /** Mount with a request to open; the dialog is keyed so every open starts fresh. */
  request: DuplicateRequest
  onClose: () => void
}

const LABEL_CLASS =
  'text-label font-extrabold uppercase tracking-caps text-ink-tertiary'
const BUTTON_CLASS =
  'inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-60'
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), [tabindex="0"]'

// The "Duplicate recipe" dialog anchored to the row or card that opened it.
const DuplicateRecipeDialog = ({
  request,
  onClose,
}: DuplicateRecipeDialogProps) => {
  const { t } = useTranslation()
  const { recipe, anchor } = request
  const { households, activeHouseholdId } = useHousehold()
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [position, setPosition] = useState<DialogPosition | null>(null)
  const [name, setName] = useState(() =>
    buildCopyTitle(recipe.title, t('recipes.copySuffix'))
  )
  const [householdId, setHouseholdId] = useState(
    activeHouseholdId ?? households[0]?.id ?? ''
  )
  const { submit, busy, failed } = useDuplicateSubmit(recipe, onClose)

  const household = households.find((h) => h.id === householdId)
  const canSubmit = canSubmitDuplicate(name, busy)

  const handleSubmit = () => {
    if (!canSubmit) return
    void submit({
      name,
      household,
      isActiveHousehold: !household || household.id === activeHouseholdId,
    })
  }

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const { width, height } = panel.getBoundingClientRect()
    setPosition(
      placeDuplicateDialog(
        anchor,
        { width, height },
        { width: window.innerWidth, height: window.innerHeight }
      )
    )
  }, [anchor])

  // Name is selected on open so the user can just type; focus goes back to where it was on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    inputRef.current?.select()

    return () => {
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (!panelRef.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('resize', onClose)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()

      return
    }
    if (e.key === 'Enter' && e.target === inputRef.current) {
      e.preventDefault()
      handleSubmit()

      return
    }
    if (e.key !== 'Tab') return
    const focusable = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []
    )
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (!first || !last) return
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return createPortal(
    // The key handler only traps Tab inside the dialog.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('recipes.duplicateDialog.title')}
      onKeyDown={handleKeyDown}
      className={`${position ? '' : 'invisible '}fixed z-anchored flex w-95 max-w-[calc(100vw-16px)] flex-col gap-3 rounded-popup bg-surface-overlay p-4 shadow-dialog ring-1 ring-line motion-safe:animate-duplicate-dialog-in`}
      style={anchoredStyle(position)}
    >
      <div className="flex flex-col">
        <b className="text-body text-ink">
          {t('recipes.duplicateDialog.title')}
        </b>
        <span className="text-xs text-ink-secondary">
          {t('recipes.duplicateDialog.subtitle')}
        </span>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={LABEL_CLASS}>{t('recipes.duplicateDialog.name')}</span>
        <input
          ref={inputRef}
          value={name}
          maxLength={300}
          disabled={busy}
          aria-label={t('recipes.duplicateDialog.nameAria')}
          onChange={(e) => setName(e.target.value)}
          className="h-11 rounded-xl border-none bg-surface-card px-3 text-input md:text-body text-ink caret-action shadow-[inset_0_0_0_2px_var(--color-action)] outline-none selection:bg-action-tint disabled:opacity-60"
        />
      </label>
      {households.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <span className={LABEL_CLASS}>
            {t('recipes.duplicateDialog.household')}
          </span>
          <HouseholdSelect
            households={households}
            value={householdId}
            disabled={busy}
            onChange={setHouseholdId}
          />
        </div>
      )}
      {failed && (
        <p role="alert" className="text-meta text-danger-ink">
          {t('recipes.duplicateFailed')}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className={`${BUTTON_CLASS} bg-control text-ink hover:bg-control-hover disabled:hover:bg-control`}
          disabled={busy}
          onClick={onClose}
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className={`${BUTTON_CLASS} bg-action text-action-foreground enabled:hover:bg-action-hover`}
          disabled={!canSubmit}
          onClick={handleSubmit}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 9h11v11H9zM5 15V4h11" />
          </svg>
          {t('recipes.duplicateDialog.submit')}
        </button>
      </div>
    </div>,
    document.body
  )
}

export default DuplicateRecipeDialog
