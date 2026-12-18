import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useRecipes } from '@carrot/shared/hooks/useRecipes'
import { useRelatedRecipes } from '@carrot/shared/hooks/useRelatedRecipes'
import SkeletonRegion from '../Skeleton/SkeletonRegion'
import SkeletonText from '../Skeleton/SkeletonText'
import PopupRelated from './PopupRelated'

const PLACEHOLDER_ROWS = ['w-3/4', 'w-1/2', 'w-2/3'] as const

interface PopupRelatedSectionProps {
  recipeId: string
  onOpen: (id: string) => void
  desktop: boolean
}

const PopupRelatedSection = ({
  recipeId,
  onOpen,
  desktop,
}: PopupRelatedSectionProps) => {
  const { t } = useTranslation()
  const { recipes, isLoading: recipesLoading } = useRecipes()
  const {
    relatedRecipes,
    isLoading: relatedLoading,
    save,
  } = useRelatedRecipes(recipeId)
  const [picking, setPicking] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const pickerRef = useRef<HTMLDivElement>(null)
  const linkButtonRef = useRef<HTMLButtonElement>(null)
  const wasPicking = useRef(false)
  const candidates = useMemo(
    () => recipes.filter((recipe) => recipe.id !== recipeId),
    [recipeId, recipes]
  )

  const openPicker = () => {
    setSelected(relatedRecipes.map((recipe) => recipe.id))
    setPicking(true)
  }
  const toggle = (id: string) =>
    setSelected((ids) =>
      ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]
    )
  const handleDone = () => {
    if (save.isPending) return
    save
      .mutateAsync(selected)
      .then(() => setPicking(false))
      .catch(() => toast.danger(t('common.somethingWentWrong')))
  }

  // The "Link" button stays put while the picker opens below it, so move focus in and back out.
  useEffect(() => {
    if (picking)
      pickerRef.current
        ?.querySelector<HTMLElement>('input, button')
        ?.focus({ preventScroll: false })
    else if (wasPicking.current) linkButtonRef.current?.focus()
    wasPicking.current = picking
  }, [picking])

  return (
    <div className="flex flex-col gap-2">
      <PopupRelated
        items={relatedRecipes}
        onOpen={onOpen}
        onLink={openPicker}
        linkButtonRef={linkButtonRef}
        desktop={desktop}
        loading={relatedLoading}
      />
      {picking && (
        // Escape handler catches key events bubbling up from the picker's controls.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          ref={pickerRef}
          role="group"
          aria-label={t('relatedRecipes.linkRecipe')}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            event.stopPropagation()
            setPicking(false)
          }}
          className="rounded-xl border border-line p-3"
        >
          <div className="max-h-44 space-y-2 overflow-y-auto overscroll-contain">
            {recipesLoading && (
              <SkeletonRegion className="space-y-2">
                {PLACEHOLDER_ROWS.map((width) => (
                  <SkeletonText key={width} className="text-sm" width={width} />
                ))}
              </SkeletonRegion>
            )}
            {candidates.map((recipe) => (
              <label key={recipe.id} className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(recipe.id)}
                  onChange={() => toggle(recipe.id)}
                  className="accent-action"
                />
                {recipe.title}
              </label>
            ))}
          </div>
          <div className="mt-3 flex justify-end gap-3 text-sm font-bold">
            <button type="button" onClick={() => setPicking(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              aria-disabled={save.isPending || undefined}
              onClick={handleDone}
              className="text-action-ink aria-disabled:opacity-50"
            >
              {t('common.done')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default PopupRelatedSection
