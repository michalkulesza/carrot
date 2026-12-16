import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { getFullDeleteLabel } from '@carrot/shared/utils/recipeDeleteLabels'

interface EditDeleteZoneProps {
  confirming: boolean
  busy: boolean
  canDelete: boolean
  householdName: string | null
  isAuthor: boolean
  onRequestDelete: () => void
  onCancelDelete: () => void
  onRemoveFromHousehold: () => void
  onDeleteEverywhere: () => void
}

const CONFIRM_BUTTON =
  'flex h-12 w-full items-center justify-center rounded-xl px-3 text-center text-body font-extrabold aria-disabled:opacity-60 lg:h-auto lg:py-2.25 lg:text-sm'

const EditDeleteZone = ({
  confirming,
  busy,
  canDelete,
  householdName,
  isAuthor,
  onRequestDelete,
  onCancelDelete,
  onRemoveFromHousehold,
  onDeleteEverywhere,
}: EditDeleteZoneProps) => {
  const { t } = useTranslation()
  const deleteRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(confirming)
  // The button that was focused is replaced when the panel swaps, so move focus to its successor.
  useEffect(() => {
    if (wasConfirming.current === confirming) return
    wasConfirming.current = confirming
    if (confirming) cancelRef.current?.focus()
    else deleteRef.current?.focus()
  }, [confirming])
  const guard = (action: () => void) => () => {
    if (!busy) action()
  }
  if (!canDelete && !confirming) return null

  return (
    <div className="border-t border-line pt-3 lg:pt-3.5">
      {confirming ? (
        <div className="flex flex-col gap-2.5 rounded-control bg-danger-tint p-3.5 lg:rounded-xl lg:px-3.5 lg:py-3">
          <span
            role="alert"
            className="text-body font-extrabold text-danger-ink lg:text-sm"
          >
            {t('recipes.deleteThisRecipe')}
          </span>
          <div className="flex flex-col gap-2">
            {householdName && (
              <button
                type="button"
                onClick={guard(onRemoveFromHousehold)}
                aria-disabled={busy || undefined}
                className={`${CONFIRM_BUTTON} bg-surface-raised text-danger-ink`}
              >
                {t('recipes.deleteFromHousehold', { name: householdName })}
              </button>
            )}
            {isAuthor && (
              <button
                type="button"
                onClick={guard(onDeleteEverywhere)}
                aria-disabled={busy || undefined}
                className={`${CONFIRM_BUTTON} bg-danger-ink text-ink-inverse`}
              >
                {getFullDeleteLabel(t, householdName)}
              </button>
            )}
            <button
              type="button"
              ref={cancelRef}
              onClick={guard(onCancelDelete)}
              aria-disabled={busy || undefined}
              className={`${CONFIRM_BUTTON} bg-surface-raised text-ink`}
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          ref={deleteRef}
          onClick={guard(onRequestDelete)}
          aria-disabled={busy || undefined}
          className="flex h-(--size-control) w-full items-center justify-center gap-2 rounded-control bg-danger-tint text-base font-extrabold text-danger-ink aria-disabled:opacity-60 lg:h-auto lg:justify-start lg:rounded-none lg:bg-transparent lg:py-2 lg:text-sm"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
          {t('recipes.deleteRecipe')}
        </button>
      )}
    </div>
  )
}

export default EditDeleteZone
