import { useRef, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import AddRecipeError from './AddRecipeError'
import AddRecipeHeader from './AddRecipeHeader'
import AddRecipePrimaryButton from './AddRecipePrimaryButton'
import { ChevronLeftIcon } from './Icons'
import ImportLoadingState from './ImportLoadingState'
import ImportPhotoPanel from './ImportPhotoPanel'
import ImportTextPanel from './ImportTextPanel'
import type { ImportMode } from './importSources'
import { useRefocusAfterLoading } from './useRefocusAfterLoading'

interface AddRecipeImportViewProps {
  mode: Exclude<ImportMode, 'url'>
  text: string
  onTextChange: (value: string) => void
  onPasteText: () => void
  photo: File | null
  photoPreview: string | null
  onPhotoChange: (file: File | null) => void
  loading: boolean
  canSubmit: boolean
  error: string | null
  onSubmit: () => void
  onBack: () => void
  onClose: () => void
}

const AddRecipeImportView = ({
  mode,
  text,
  onTextChange,
  onPasteText,
  photo,
  photoPreview,
  onPhotoChange,
  loading,
  canSubmit,
  error,
  onSubmit,
  onBack,
  onClose,
}: AddRecipeImportViewProps) => {
  const { t } = useTranslation()
  const bodyRef = useRef<HTMLDivElement>(null)
  useRefocusAfterLoading(bodyRef, loading)
  const title =
    mode === 'text' ? t('addRecipe.pasteText') : t('addRecipe.fromPhoto')

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (canSubmit && !loading) onSubmit()
  }

  const backButton = (
    <button
      type="button"
      onClick={onBack}
      aria-label={t('common.back')}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-control text-ink-body cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-fill-strong"
    >
      <ChevronLeftIcon />
    </button>
  )

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col gap-4 text-ink"
    >
      <div
        ref={bodyRef}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-5 [scrollbar-width:none] sm:p-0"
      >
        <AddRecipeHeader title={title} leading={backButton} onClose={onClose} />

        {loading ? (
          <ImportLoadingState mode={mode} />
        ) : (
          <>
            {mode === 'image' ? (
              <ImportPhotoPanel
                photo={photo}
                photoPreview={photoPreview}
                onPhotoChange={onPhotoChange}
              />
            ) : (
              <ImportTextPanel
                text={text}
                onTextChange={onTextChange}
                onPasteText={onPasteText}
              />
            )}

            <AddRecipeError message={error} />
          </>
        )}
      </div>

      <div className="flex items-center justify-end gap-2.5 px-5 pb-5 sm:p-0">
        <button
          type="button"
          onClick={onBack}
          disabled={loading}
          className="h-11 rounded-[13px] bg-control px-[18px] text-[15px] font-semibold text-ink cursor-pointer transition-colors motion-reduce:transition-none enabled:hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-fill-strong disabled:cursor-default disabled:opacity-60"
        >
          {t('common.cancel')}
        </button>
        <AddRecipePrimaryButton
          label={loading ? t('importJobs.running') : t('addRecipe.import')}
          disabled={!canSubmit || loading}
        />
      </div>
    </form>
  )
}

export default AddRecipeImportView
