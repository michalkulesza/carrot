import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import {
  MAX_PHOTO_INPUT_BYTES,
  validatePhotoFile,
} from '../../utils/uploadValidation'
import { CloseIcon, CameraIcon, UploadIcon } from './Icons'
import { ABOVE_HIT_AREA, STRETCHED_HIT_AREA } from '../RecipesTable/helpers'

interface ImportPhotoPanelProps {
  photo: File | null
  photoPreview: string | null
  onPhotoChange: (file: File | null) => void
}

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif'

const ImportPhotoPanel = ({
  photo,
  photoPreview,
  onPhotoChange,
}: ImportPhotoPanelProps) => {
  const { t } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

  const panelRef = useRef<HTMLDivElement>(null)
  const removeRef = useRef<HTMLButtonElement>(null)
  const hadPhoto = useRef(photo !== null)

  // Choosing or removing a photo swaps the drop zone and the preview: the focused control
  // unmounts, so hand focus to its counterpart.
  useEffect(() => {
    const hasPhoto = photo !== null
    if (hasPhoto === hadPhoto.current) return
    hadPhoto.current = hasPhoto

    const active = document.activeElement
    if (
      active &&
      active !== document.body &&
      panelRef.current?.contains(active)
    )
      return

    if (hasPhoto) removeRef.current?.focus({ preventScroll: true })
    else
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>('[data-refocus]') ?? []
      )
        .find((element) => element.getClientRects().length > 0)
        ?.focus({ preventScroll: true })
  }, [photo])

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return

    const rejection = validatePhotoFile(file)
    if (rejection) {
      toast.danger(
        rejection === 'type'
          ? t('addRecipe.photoUnsupported')
          : t('addRecipe.photoTooLarge', {
              max: MAX_PHOTO_INPUT_BYTES / (1024 * 1024),
            }),
        { timeout: 4000 }
      )

      return
    }
    onPhotoChange(file)
  }

  return (
    <div ref={panelRef} className="flex flex-col gap-3">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => {
          handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
      {photo && photoPreview ? (
        <div className="flex items-center gap-4 rounded-popup border-[1.5px] border-source-image-border bg-source-image-surface p-4">
          <div className="relative aspect-[3/4] w-22 shrink-0 overflow-hidden rounded-field border-[1.5px] border-source-image-border">
            <img
              src={photoPreview}
              alt=""
              className="h-full w-full object-cover"
            />
          </div>
          <span className="min-w-0 flex-1 truncate text-sm font-bold text-source-image-title">
            {photo.name}
          </span>
          <button
            ref={removeRef}
            type="button"
            onClick={() => onPhotoChange(null)}
            aria-label={t('addRecipe.removePhoto')}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[rgba(31,29,43,0.7)] text-white cursor-pointer transition-colors motion-reduce:transition-none hover:bg-[rgba(31,29,43,0.9)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-source-image-solid"
          >
            <CloseIcon size={12} strokeWidth={3} />
          </button>
        </div>
      ) : (
        <>
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              handleFiles(event.dataTransfer.files)
            }}
            className="relative hidden cursor-pointer flex-col items-center gap-3.5 rounded-popup border-2 border-dashed border-source-image-border-strong bg-source-image-surface px-5 py-7 text-center hover:border-source-image-solid hover:bg-source-image-surface-hover has-[[data-primary-action]:focus-visible]:outline-2 has-[[data-primary-action]:focus-visible]:outline-offset-2 has-[[data-primary-action]:focus-visible]:outline-source-image-solid sm:flex"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-source-image-tile text-source-image-solid dark:text-source-image-hint">
              <UploadIcon />
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-subtitle font-extrabold text-source-image-title">
                {t('addRecipe.dropPhoto')}
              </span>
              <span className="text-sm text-ink-secondary">
                {t('addRecipe.dropFormats')}
              </span>
            </span>
            <span className="flex gap-2">
              {/* The drop zone's one primary control: its hit area covers the whole zone. */}
              <button
                type="button"
                data-primary-action=""
                data-refocus=""
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer items-center gap-1.5 rounded-xl bg-source-image-solid px-4 py-2.5 text-sm font-extrabold text-white focus-visible:outline-none ${STRETCHED_HIT_AREA}`}
              >
                {t('addRecipe.chooseFile')}
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className={`${ABOVE_HIT_AREA} flex items-center gap-1.5 rounded-xl border-[1.5px] border-source-image-border-strong bg-surface-raised px-4 py-2.5 text-sm font-extrabold text-source-image-hint cursor-pointer transition-colors motion-reduce:transition-none hover:bg-source-image-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-source-image-solid`}
              >
                {t('addRecipe.takePhoto')}
              </button>
            </span>
          </div>
          <div className="flex flex-col gap-2.5 sm:hidden">
            <button
              type="button"
              data-refocus=""
              onClick={() => cameraInputRef.current?.click()}
              className="flex h-37.5 flex-col items-center justify-center gap-2.5 rounded-popup bg-source-image-solid text-subtitle font-extrabold text-white cursor-pointer transition-[filter] motion-reduce:transition-none hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-source-image-solid"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-raised/20">
                <CameraIcon />
              </span>
              {t('addRecipe.takePhoto')}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-(--size-control) items-center justify-center rounded-control border-[1.5px] border-source-image-border-strong bg-source-image-surface text-body font-extrabold text-source-image-hint cursor-pointer transition-colors motion-reduce:transition-none hover:bg-source-image-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-source-image-solid"
            >
              {t('addRecipe.chooseFile')}
            </button>
          </div>
          <div className="flex flex-col gap-2 px-0.5 py-1.5 sm:grid sm:grid-cols-3 sm:gap-2 sm:p-0">
            {[
              ['☀', t('addRecipe.tipLight')],
              ['▢', t('addRecipe.tipFrame')],
              ['✎', t('addRecipe.tipHandwriting')],
            ].map(([icon, label]) => (
              <div
                key={label}
                className="flex items-center gap-2.5 text-sm font-bold text-ink-body sm:gap-2 sm:text-meta"
              >
                <span className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-source-image-tile text-xs text-source-image-hint sm:h-6 sm:w-6">
                  {icon}
                </span>
                {label}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export default ImportPhotoPanel
