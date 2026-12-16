import { useRef, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import AddRecipeError from './AddRecipeError'
import AddRecipeHeader from './AddRecipeHeader'
import AddRecipeLinkField from './AddRecipeLinkField'
import AddRecipePrimaryButton from './AddRecipePrimaryButton'
import AddRecipeTile from './AddRecipeTile'
import ImportLoadingState from './ImportLoadingState'
import { ListIcon, PlusIcon, CameraIcon } from './Icons'
import type { ImportMode } from './importSources'
import { useRefocusAfterLoading } from './useRefocusAfterLoading'

interface AddRecipeLinkViewProps {
  url: string
  onUrlChange: (value: string) => void
  onLinkPasted: (value: string) => void
  loading: boolean
  creating: boolean
  error: string | null
  canSubmit: boolean
  onSubmit: () => void
  onClose: () => void
  onModeChange: (mode: ImportMode) => void
  onWriteYourself: () => void
  library: ReactNode
}

const AddRecipeLinkView = ({
  url,
  onUrlChange,
  onLinkPasted,
  loading,
  creating,
  error,
  canSubmit,
  onSubmit,
  onClose,
  onModeChange,
  onWriteYourself,
  library,
}: AddRecipeLinkViewProps) => {
  const { t } = useTranslation()
  const busy = loading || creating
  const bodyRef = useRef<HTMLDivElement>(null)
  useRefocusAfterLoading(bodyRef, loading)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (canSubmit && !busy) onSubmit()
  }

  const handlePasteTextTile = () => onModeChange('text')
  const handlePhotoTile = () => onModeChange('image')

  return (
    <div
      ref={bodyRef}
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-5 text-ink [scrollbar-width:none] sm:p-0"
    >
      <AddRecipeHeader
        title={t('addRecipe.title')}
        subtitle={t('addRecipe.subtitle')}
        onClose={onClose}
      />

      {loading ? (
        <ImportLoadingState mode="url" />
      ) : (
        <>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <AddRecipeLinkField
              url={url}
              onUrlChange={onUrlChange}
              onLinkPasted={onLinkPasted}
              disabled={busy}
            />
            <div className="flex justify-end">
              <AddRecipePrimaryButton
                label={t('addRecipe.importRecipe')}
                disabled={!canSubmit || busy}
                icon={<PlusIcon size={17} />}
              />
            </div>
          </form>

          <AddRecipeError message={error} />

          <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.08em] text-ink-tertiary">
            <span className="h-px flex-1 bg-line" />
            {t('common.or')}
            <span className="h-px flex-1 bg-line" />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <AddRecipeTile
              icon={<PlusIcon />}
              title={t('addRecipe.writeYourself')}
              hint={t('addRecipe.blankRecipe')}
              disabled={busy}
              onClick={onWriteYourself}
            />
            <AddRecipeTile
              icon={<ListIcon />}
              title={t('addRecipe.pasteText')}
              hint={t('addRecipe.fromNotes')}
              disabled={busy}
              onClick={handlePasteTextTile}
            />
            <AddRecipeTile
              icon={<CameraIcon />}
              title={t('addRecipe.fromPhoto')}
              hint={t('addRecipe.tilePhotoHint')}
              disabled={busy}
              onClick={handlePhotoTile}
            />
          </div>

          {library}
        </>
      )}
    </div>
  )
}

export default AddRecipeLinkView
