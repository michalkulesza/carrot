import { createUuid } from '@carrot/shared/utils/randomId'
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { analytics } from '@carrot/shared/analytics'
import { useTranslation } from 'react-i18next'
import { ModalContainer, ModalDialog, toast } from '@heroui/react'
import {
  getRateLimitMessage,
  isAiConsentRequiredError,
  isTimeoutError,
} from '@carrot/shared/api/errors'
import type { ImportJob, RecipeOut } from '@carrot/shared/types'
import {
  enqueueImportJob,
  listMyRecipes,
  saveRecipe,
  setRecipeHouseholds,
} from '../../api/client'
import { useHousehold } from '../../context/useHousehold'
import { useRouteNavigation } from '../../routing/useRouteNavigation'
import AddRecipeImportView from './AddRecipeImportView'
import AddRecipeLibrary from './AddRecipeLibrary'
import AddRecipeLinkView from './AddRecipeLinkView'
import {
  buildBlankRecipePayload,
  getCanSubmit,
  readClipboard,
  toAnalyticsKind,
} from './helpers'
import type { ImportMode } from './importSources'
import { useFocusLibrary } from './useFocusLibrary'
import type { AddRecipeFocus } from '../../routing/routeState'
import Modal from '../AnimatedModal'
import { announce } from '../LiveAnnouncer/announcer'
import {
  MAX_PHOTO_UPLOAD_BYTES,
  preparePhotoForUpload,
} from '../../utils/uploadValidation'

interface AddRecipeModalProps {
  isOpen: boolean
  initialImportMode?: ImportMode
  /** Scrolls to and focuses a section once the modal has rendered. */
  initialFocus?: AddRecipeFocus | null
  onClose: () => void
  onSaved?: () => void
  onImportEnqueued: (job: ImportJob) => void
  onImportModeChange?: (mode: ImportMode) => void
}

const AddRecipeModal = ({
  isOpen,
  initialImportMode = 'url',
  initialFocus = null,
  onClose,
  onSaved,
  onImportEnqueued,
  onImportModeChange,
}: AddRecipeModalProps) => {
  const { t } = useTranslation()
  const { activeHouseholdId, activeHousehold } = useHousehold()
  const { openRecipe } = useRouteNavigation()
  const [importMode, setImportMode] = useState<ImportMode>(initialImportMode)
  const [url, setUrl] = useState('')
  const [pastedText, setPastedText] = useState('')
  const [photoState, setPhotoState] = useState<{
    file: File | null
    preview: string | null
  }>({ file: null, preview: null })
  const { file: photo, preview: photoPreview } = photoState
  const [loading, setLoading] = useState(false)
  const submittingRef = useRef(false)
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const creatingRef = useRef(false)
  const [linking, setLinking] = useState(false)
  const linkingRef = useRef(false)
  const {
    data: myRecipes = [],
    isLoading: myRecipesLoading,
    isError: myRecipesError,
    refetch: refetchMyRecipes,
  } = useQuery({
    queryKey: ['recipes', 'mine'],
    queryFn: listMyRecipes,
    enabled: isOpen,
  })

  /* Success paths leave the busy flags set until the modal is gone, so a
     rapid second click cannot start a duplicate; clear everything on open. */
  const [prevOpen, setPrevOpen] = useState(isOpen)
  const [prevInitialMode, setPrevInitialMode] = useState(initialImportMode)
  if (isOpen !== prevOpen || initialImportMode !== prevInitialMode) {
    setPrevOpen(isOpen)
    setPrevInitialMode(initialImportMode)
    if (isOpen) {
      if (!prevOpen) {
        setUrl('')
        setPastedText('')
        setPhotoState({ file: null, preview: null })
        setLoading(false)
        setError(null)
        setCreating(false)
        setLinking(false)
      }
      setImportMode(initialImportMode)
    }
  }

  // The refs mirror the busy flags above; they cannot be written during render.
  useEffect(() => {
    if (!isOpen) return

    submittingRef.current = false
    creatingRef.current = false
    linkingRef.current = false
    idempotencyRef.current = null
  }, [isOpen])

  // The preview URL is created in the change handler; release it when replaced or unmounted.
  useEffect(
    () => () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview)
    },
    [photoPreview]
  )

  const handlePhotoChange = (file: File | null) =>
    setPhotoState({ file, preview: file ? URL.createObjectURL(file) : null })

  const handleLink = async (recipe: RecipeOut) => {
    if (!activeHouseholdId || linkingRef.current) return
    linkingRef.current = true
    setLinking(true)
    setError(null)
    try {
      const householdIds = Array.from(
        new Set([...recipe.household_ids, activeHouseholdId])
      )
      await setRecipeHouseholds(recipe.id, householdIds)
      toast.success(t('addRecipe.recipeAddedToHousehold'), { timeout: 3000 })
      onSaved?.()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('addRecipe.failedToAdd'))
      linkingRef.current = false
      setLinking(false)
    }
  }

  const handleClose = () => onClose()

  const handlePasteText = async () => {
    const text = await readClipboard()
    if (text !== null) setPastedText(text)
  }

  const enqueue = async (kind: ImportMode, input: Record<string, string>) => {
    if (submittingRef.current || creatingRef.current) return
    submittingRef.current = true
    analytics.track('add_recipe_started', { kind: toAnalyticsKind(kind) })
    setLoading(true)
    setError(null)
    try {
      /* A retry of the same input reuses its key so the API dedupes it. */
      const signature = JSON.stringify([kind, input])
      if (idempotencyRef.current?.signature !== signature)
        idempotencyRef.current = { signature, key: createUuid() }
      const job = await enqueueImportJob({
        kind,
        input,
        idempotency_key: idempotencyRef.current.key,
        entry_point: 'web',
      })
      onImportEnqueued(job)
      toast.success(t('importJobs.queued'), { timeout: 3000 })
      onClose()
    } catch (err) {
      const rateLimit = getRateLimitMessage(err)
      if (isAiConsentRequiredError(err)) setError(t('aiConsent.required'))
      else if (rateLimit) setError(t(rateLimit.key, rateLimit.params))
      else if (isTimeoutError(err)) setError(t('common.requestTimedOut'))
      else
        setError(
          err instanceof Error ? err.message : t('importJobs.enqueueFailed')
        )
      submittingRef.current = false
      setLoading(false)
    }
  }

  const enqueuePhoto = (file: File) => {
    if (submittingRef.current || creatingRef.current) return
    submittingRef.current = true
    setLoading(true)
    preparePhotoForUpload(file)
      .then(({ base64, mimeType }) => {
        // enqueue() takes the submit lock itself.
        submittingRef.current = false
        void enqueue('image', { image_base64: base64, mime_type: mimeType })
      })
      .catch((err: unknown) => {
        submittingRef.current = false
        setLoading(false)
        setError(
          err instanceof Error && err.message === 'size'
            ? t('addRecipe.photoTooLarge', {
                max: MAX_PHOTO_UPLOAD_BYTES / (1024 * 1024),
              })
            : t('importJobs.enqueueFailed')
        )
      })
  }

  const canSubmit = getCanSubmit(importMode, url, pastedText, photo)

  const handleSubmit = () => {
    if (importMode === 'url') void enqueue('url', { url: url.trim() })
    else if (importMode === 'text')
      void enqueue('text', { text: pastedText.trim() })
    else if (photo) enqueuePhoto(photo)
  }

  const handleModeChange = (mode: ImportMode) => {
    setImportMode(mode)
    onImportModeChange?.(mode)
  }

  const unlinkedRecipes = myRecipes.filter(
    (r) => !activeHouseholdId || !r.household_ids.includes(activeHouseholdId)
  )

  const libraryRef = useFocusLibrary({
    isOpen,
    enabled: initialFocus === 'library' && importMode === 'url',
  })

  const handleModalOpenChange = (open: boolean) => {
    if (!open) handleClose()
  }

  const handleBack = () => handleModeChange('url')

  const handleLinkPasted = (value: string) => {
    announce(t('a11y.library.pasteImportStarted'))
    setUrl(value)
    void enqueue('url', { url: value })
  }

  const handleWriteYourself = async () => {
    if (creatingRef.current || submittingRef.current) return
    creatingRef.current = true
    analytics.track('add_recipe_started', { kind: 'blank' })
    setCreating(true)
    setError(null)
    try {
      const recipe = await saveRecipe(
        buildBlankRecipePayload(t('addRecipe.untitledRecipe'))
      )
      onSaved?.()
      openRecipe(recipe.id, { editing: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : t('addRecipe.failedToSave'))
      creatingRef.current = false
      setCreating(false)
    }
  }

  const library = (
    <AddRecipeLibrary
      recipes={unlinkedRecipes}
      totalCount={myRecipes.length}
      isLoading={myRecipesLoading}
      isError={myRecipesError}
      onRetry={() => void refetchMyRecipes()}
      householdName={activeHousehold?.name}
      linking={linking}
      onLink={handleLink}
      sectionRef={libraryRef}
    />
  )

  return (
    <Modal isOpen={isOpen} onOpenChange={handleModalOpenChange}>
      <ModalContainer
        size="lg"
        scroll="inside"
        className="!rounded-none overflow-hidden sm:!rounded-3xl"
      >
        <ModalDialog
          aria-label={t('addRecipe.title')}
          className="relative flex !h-dvh !max-h-none !w-screen !max-w-none flex-col !rounded-none !bg-linear-to-b !from-panel-from !to-panel-to !p-0 sm:!h-auto sm:!max-h-[calc(100dvh-2rem)] sm:!w-[min(600px,calc(100vw-5rem))] sm:!max-w-150 sm:!rounded-[28px] sm:!p-6 sm:!shadow-dialog"
        >
          {importMode === 'url' ? (
            <AddRecipeLinkView
              url={url}
              onUrlChange={setUrl}
              onLinkPasted={handleLinkPasted}
              loading={loading}
              creating={creating}
              error={error}
              canSubmit={canSubmit}
              onSubmit={handleSubmit}
              onClose={handleClose}
              onModeChange={handleModeChange}
              onWriteYourself={handleWriteYourself}
              library={library}
            />
          ) : (
            <AddRecipeImportView
              mode={importMode}
              text={pastedText}
              onTextChange={setPastedText}
              onPasteText={handlePasteText}
              photo={photo}
              photoPreview={photoPreview}
              onPhotoChange={handlePhotoChange}
              loading={loading}
              canSubmit={canSubmit}
              error={error}
              onSubmit={handleSubmit}
              onBack={handleBack}
              onClose={handleClose}
            />
          )}
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default AddRecipeModal
