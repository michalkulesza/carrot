import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeTaxonomy } from '@carrot/shared/taxonomy'
import type { RecipeOut } from '@carrot/shared/types'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../utils/focusRing'
import { normalizeAllergenKey } from '../../pages/SettingsPage/helpers'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'
import TaxonomyRow from '../TaxonomyRow'
import { getRecipeAllergens, type EditState } from './helpers'

interface EditIdentityProps {
  recipe: RecipeOut
  draft: EditState
  onTitleChange: (value: string) => void
  taxonomy: RecipeTaxonomy
  onTaxonomyChange: (taxonomy: RecipeTaxonomy) => void
  fileInputRef: RefObject<HTMLInputElement | null>
  photoRef: RefObject<HTMLDivElement | null>
  imgUploading: boolean
  onRemovePhoto: () => void
}

const PHOTO_BUTTON = `flex items-center justify-center rounded-full bg-surface-raised/95 aria-disabled:opacity-60 ${FOCUS_RING}`

const Trash = () => (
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
)

const Camera = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
)

const EditIdentity = ({
  recipe,
  draft,
  onTitleChange,
  taxonomy,
  onTaxonomyChange,
  fileInputRef,
  photoRef,
  imgUploading,
  onRemovePhoto,
}: EditIdentityProps) => {
  const { t } = useTranslation()
  const thumbnail = proxyUrl(draft.thumbnail_url)
  const allergens = getRecipeAllergens(recipe)
  const pickPhoto = () => fileInputRef.current?.click()

  return (
    <>
      <div
        ref={photoRef}
        className="relative h-47.5 shrink-0 overflow-hidden rounded-popup bg-control lg:-mx-2.5 lg:h-50 lg:rounded-control"
      >
        {thumbnail && (
          <NetworkImage
            src={thumbnail}
            size="hero"
            alt=""
            className="h-full w-full object-cover"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[rgba(20,16,24,0)] from-50% to-[rgba(20,16,24,0.45)]" />
        <div className="absolute inset-x-2.5 bottom-2.5 flex gap-1.5">
          <button
            type="button"
            onClick={imgUploading ? undefined : pickPhoto}
            aria-disabled={imgUploading || undefined}
            className={`${PHOTO_BUTTON} h-11 gap-1.5 whitespace-nowrap px-4 text-sm font-extrabold lg:h-auto lg:px-3 lg:py-2 lg:text-meta`}
          >
            <Camera />
            {imgUploading
              ? t('common.uploading')
              : thumbnail
                ? t('common.changePhoto')
                : t('common.addPhoto')}
          </button>
          <div className="flex-1" />
          {thumbnail && (
            <button
              type="button"
              onClick={onRemovePhoto}
              aria-label={t('recipes.removePhoto')}
              className={`${PHOTO_BUTTON} h-11 w-11 text-danger-ink lg:h-8.5 lg:w-8.5`}
            >
              <Trash />
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {allergens.length > 0 && (
          <div className="flex flex-wrap gap-1.5 lg:-mb-1.5">
            {allergens.map((allergen) => (
              <span
                key={allergen}
                className="rounded-full bg-control px-2.25 py-0.75 text-xs font-bold text-ink-tertiary"
              >
                <span aria-hidden="true">⚠</span>{' '}
                {t(`allergens.${normalizeAllergenKey(allergen)}`, {
                  defaultValue: allergen,
                })}
              </span>
            ))}
          </div>
        )}
        <textarea
          value={draft.title}
          onChange={(event) => onTitleChange(event.target.value)}
          rows={2}
          placeholder={t('recipes.recipeNamePlaceholder')}
          aria-label={t('recipes.recipeNamePlaceholder')}
          className={`resize-none rounded-xl border-[1.5px] border-input-border bg-surface-raised px-3 py-2.5 text-title font-extrabold leading-[1.2] text-ink ${FIELD_FOCUS_RING} lg:-mx-2.25 lg:rounded-field lg:border-transparent lg:bg-transparent lg:px-2 lg:py-1.5 lg:hover:bg-surface-card lg:focus:bg-surface-raised`}
        />
        <TaxonomyRow taxonomy={taxonomy} onChange={onTaxonomyChange} />
      </div>
    </>
  )
}

export default EditIdentity
