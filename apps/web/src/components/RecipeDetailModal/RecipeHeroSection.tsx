import { useId, useState, type ChangeEvent, type RefObject } from 'react'
import {
  Calendar,
  Edit2,
  Link,
  Share2,
  ShoppingCart,
  Star,
} from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipeTaxonomy } from '@carrot/shared/taxonomy'
import type { RecipeOut } from '@carrot/shared/types'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'
import NewTabNotice from '../NewTabNotice'
import TaxonomyRow from '../TaxonomyRow'
import AllergenBadges from './AllergenBadges'
import {
  getHeaderBg,
  getRecipeAllergens,
  type EditState,
  type Mode,
} from './helpers'
import EditLine from './EditLine'
import ShareRecipeDialog from './ShareRecipeDialog'

interface RecipeHeroSectionProps {
  recipe: RecipeOut
  draft: EditState
  mode: Mode
  onTitleChange: (v: string) => void
  taxonomy: RecipeTaxonomy
  onTaxonomyChange: (taxonomy: RecipeTaxonomy) => void
  fileInputRef: RefObject<HTMLInputElement | null>
  onThumbnailFile: (e: ChangeEvent<HTMLInputElement>) => void
  imgUploading: boolean
  addMode: boolean
  onToggleAddMode: () => void
  onOpenMealPlan: () => void
  onToggleFavourite: () => void
  onEdit: () => void
  readOnly?: boolean
  part?: 'all' | 'image' | 'details'
  renderFileInput?: boolean
}

const RecipeHeroSection = ({
  recipe,
  draft,
  mode,
  onTitleChange,
  taxonomy,
  onTaxonomyChange,
  fileInputRef,
  onThumbnailFile,
  imgUploading,
  addMode,
  onToggleAddMode,
  onOpenMealPlan,
  onToggleFavourite,
  onEdit,
  readOnly = false,
  part = 'all',
  renderFileInput = true,
}: RecipeHeroSectionProps) => {
  const { t } = useTranslation()
  const newTabNoticeId = useId()
  const r = recipe
  const sourceHref = safeHttpUrl(r.source_url)
  const displayThumb =
    mode === 'editing' ? draft.thumbnail_url : r.thumbnail_url
  const proxied = proxyUrl(displayThumb)
  const headerBg = getHeaderBg(mode)
  const allergens = getRecipeAllergens(r)
  const [shareOpen, setShareOpen] = useState(false)

  const tagRow = (
    <div className="mt-2">
      <TaxonomyRow
        taxonomy={taxonomy}
        onChange={mode === 'editing' ? onTaxonomyChange : undefined}
      />
    </div>
  )

  const desktopToolbar = part === 'details'
  const toolbar = !readOnly && mode === 'view' && part !== 'image' && (
    <div
      className={
        desktopToolbar
          ? 'mt-4 flex flex-wrap gap-2'
          : 'absolute top-3 right-3 z-raised flex gap-1'
      }
    >
      <button
        type="button"
        onClick={() => setShareOpen(true)}
        aria-label={t('publicShare.open')}
        className={
          desktopToolbar
            ? 'inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm text-ink-body hover:bg-surface-card'
            : 'w-8 h-8 flex items-center justify-center rounded-full bg-surface-raised/90 text-ink-secondary hover:bg-surface-raised shadow-sm transition-colors'
        }
      >
        <Share2 className="w-4 h-4" aria-hidden="true" />
        {desktopToolbar && t('publicShare.open')}
      </button>
      <button
        type="button"
        onClick={onToggleAddMode}
        aria-label={t('shoppingList.addToList')}
        aria-pressed={addMode}
        className={`${desktopToolbar ? 'inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm' : 'w-8 h-8 flex items-center justify-center rounded-full'} transition-colors ${
          addMode
            ? 'bg-action text-action-foreground'
            : desktopToolbar
              ? 'text-ink-body hover:bg-surface-card'
              : 'bg-surface-raised/90 text-ink-secondary hover:bg-surface-raised shadow-sm'
        }`}
      >
        <ShoppingCart className="w-4 h-4" aria-hidden="true" />
        {desktopToolbar && t('shoppingList.addToList')}
      </button>
      <button
        type="button"
        onClick={onOpenMealPlan}
        aria-label={t('mealPlan.addToMealPlan')}
        className={
          desktopToolbar
            ? 'inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm text-ink-body hover:bg-surface-card'
            : 'w-8 h-8 flex items-center justify-center rounded-full bg-surface-raised/90 text-ink-secondary hover:bg-surface-raised shadow-sm transition-colors'
        }
      >
        <Calendar className="w-4 h-4" aria-hidden="true" />
        {desktopToolbar && t('mealPlan.addToMealPlan')}
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t('common.edit')}
        className={
          desktopToolbar
            ? 'inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm text-ink-body hover:bg-surface-card'
            : 'w-8 h-8 flex items-center justify-center rounded-full bg-surface-raised/90 text-ink-secondary hover:bg-surface-raised shadow-sm transition-colors'
        }
      >
        <Edit2 className="w-4 h-4" aria-hidden="true" />
        {desktopToolbar && t('common.edit')}
      </button>
    </div>
  )

  return (
    <div className={`relative ${headerBg}`}>
      {(part !== 'details' || shareOpen) && (
        <div className="relative">
          {renderFileInput && (
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onThumbnailFile}
            />
          )}

          {part !== 'details' && proxied && (
            <NetworkImage
              src={proxied}
              size="hero"
              alt=""
              className="w-full h-64 object-cover"
              eager
            />
          )}

          {!proxied && part === 'image' && (
            <div className="h-28 bg-control" aria-hidden="true" />
          )}

          {part === 'all' && toolbar}

          <ShareRecipeDialog
            recipe={r}
            open={shareOpen}
            onClose={() => setShareOpen(false)}
          />

          {part === 'all' && mode === 'editing' && proxied && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={imgUploading}
              className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/40 text-white text-xs font-semibold cursor-pointer hover:bg-black/60 transition-colors motion-reduce:transition-none backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-default disabled:opacity-60"
            >
              {imgUploading ? t('common.uploading') : t('common.changePhoto')}
            </button>
          )}
        </div>
      )}

      {part !== 'image' && (
        <div
          className={`${readOnly ? 'mx-auto max-w-200' : ''} ${part === 'details' ? 'px-6 sm:px-10 lg:px-0' : 'px-10'} pb-1 ${proxied || part === 'details' ? 'pt-5' : 'pt-14'}`}
        >
          <div className="flex items-start gap-2">
            {!readOnly && mode === 'view' && (
              <button
                type="button"
                onClick={onToggleFavourite}
                aria-label={
                  r.is_favourite
                    ? t('recipes.removeFromFavourites')
                    : t('recipes.addToFavourites')
                }
                className={`mt-0.5 shrink-0 p-1 transition-colors ${
                  r.is_favourite
                    ? 'text-fat'
                    : 'text-ink-tertiary hover:text-fat'
                }`}
              >
                <Star
                  aria-hidden="true"
                  className="w-6 h-6"
                  fill={r.is_favourite ? 'currentColor' : 'none'}
                />
              </button>
            )}
            {mode === 'editing' ? (
              <EditLine
                value={draft.title}
                onChange={onTitleChange}
                className="flex-1 text-title font-bold leading-snug"
                multiline
              />
            ) : sourceHref ? (
              <>
                <h1 className="text-title font-bold leading-snug">
                  <a
                    href={sourceHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-describedby={newTabNoticeId}
                    className="flex items-start gap-1.5 text-ink hover:text-action-ink transition-colors"
                  >
                    <span>{r.title}</span>
                    <Link
                      className="mt-1.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                  </a>
                </h1>
                <NewTabNotice id={newTabNoticeId} />
              </>
            ) : (
              <h1 className="text-title font-bold leading-snug">{r.title}</h1>
            )}
          </div>
          {tagRow}
          {mode === 'view' && <AllergenBadges allergens={allergens} />}
          {desktopToolbar && toolbar}
        </div>
      )}

      {part !== 'image' && mode === 'editing' && !proxied && (
        <div
          className={`${part === 'details' ? 'px-6 sm:px-10 lg:px-0' : 'px-10'} pt-2`}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={imgUploading}
            className="text-sm text-action-ink underline disabled:opacity-60"
          >
            {imgUploading ? t('common.uploading') : t('common.addPhoto')}
          </button>
        </div>
      )}

      {part === 'details' && mode === 'editing' && proxied && (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={imgUploading}
          className="mt-2 text-sm text-action-ink underline disabled:opacity-60"
        >
          {imgUploading ? t('common.uploading') : t('common.changePhoto')}
        </button>
      )}
    </div>
  )
}

export default RecipeHeroSection
