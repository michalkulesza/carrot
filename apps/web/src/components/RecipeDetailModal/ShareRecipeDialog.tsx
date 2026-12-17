import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import {
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
  toast,
} from '@heroui/react'
import { createPublicShare, revokePublicShare } from '../../api/client'
import { useAnnounce } from '../../hooks/useAnnounce'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../utils/focusRing'
import ConfirmDialog from '../ConfirmDialog'
import Modal from '../AnimatedModal'
import ModalTitle from '../ModalTitle'

interface ShareRecipeDialogProps {
  recipe: RecipeOut
  open: boolean
  onClose: () => void
}

interface SurfaceProps {
  open: boolean
  onClose: () => void
  shareUrl: string | null
  shareExpiry: string | null
  sharing: boolean
  shareError: string | null
  onCreateShare: () => void
  onCopyShare: () => void
  onStopShare: () => void
}

const ShareRecipeDialogSurface = ({
  open,
  onClose,
  shareUrl,
  shareExpiry,
  sharing,
  shareError,
  onCreateShare,
  onCopyShare,
  onStopShare,
}: SurfaceProps) => {
  const { t, i18n } = useTranslation()
  const handleOpenChange = useCallback(
    (isOpen: boolean) => {
      if (!isOpen) onClose()
    },
    [onClose]
  )

  return (
    <Modal isOpen={open} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>{t('publicShare.title')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-2">
            <p className="text-sm text-ink-secondary">
              {t('publicShare.description')}
            </p>
            {shareError && (
              <p role="alert" className="text-sm text-danger-ink">
                {shareError}
              </p>
            )}
            {shareUrl && (
              <input
                readOnly
                value={shareUrl}
                aria-label={t('publicShare.link')}
                onFocus={(event) => event.currentTarget.select()}
                className={`w-full rounded-lg border border-input-border bg-surface-raised p-2 text-input text-ink md:text-xs ${FIELD_FOCUS_RING}`}
              />
            )}
            {shareExpiry && (
              <p className="text-xs text-ink-secondary">
                {t('publicShare.expires', {
                  date: new Intl.DateTimeFormat(i18n.language).format(
                    new Date(shareExpiry)
                  ),
                })}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <button
              type="button"
              onClick={onStopShare}
              className={`mr-auto cursor-pointer rounded px-3 py-2 text-sm text-danger-ink transition-colors hover:bg-control-hover motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {t('publicShare.stop')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`cursor-pointer rounded px-3 py-2 text-sm transition-colors hover:bg-control-hover motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {t('common.close')}
            </button>
            {shareUrl && !navigator.share ? (
              <button
                type="button"
                onClick={onCopyShare}
                className={`cursor-pointer rounded bg-action px-3 py-2 text-sm text-action-foreground transition-opacity hover:opacity-90 motion-reduce:transition-none ${FOCUS_RING}`}
              >
                {t('publicShare.copy')}
              </button>
            ) : (
              <button
                type="button"
                aria-disabled={sharing || undefined}
                onClick={onCreateShare}
                className={`cursor-pointer rounded bg-action px-3 py-2 text-sm text-action-foreground transition-opacity hover:opacity-90 motion-reduce:transition-none aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:hover:opacity-60 ${FOCUS_RING}`}
              >
                {sharing ? t('common.loading') : t('publicShare.share')}
              </button>
            )}
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

const ShareRecipeDialog = ({
  recipe,
  open,
  onClose,
}: ShareRecipeDialogProps) => {
  const { t } = useTranslation()
  const announce = useAnnounce()
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [shareExpiry, setShareExpiry] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const [shareError, setShareError] = useState<string | null>(null)
  const [confirmingStop, setConfirmingStop] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [stopError, setStopError] = useState<string | null>(null)

  const handleCreateShare = useCallback(async () => {
    if (sharing) return
    setSharing(true)
    setShareError(null)
    try {
      let url = shareUrl
      if (!url) {
        const share = await createPublicShare(recipe.id)
        url = share.url
        setShareUrl(share.url)
        setShareExpiry(share.expires_at)
      }
      if (navigator.share) await navigator.share({ title: recipe.title, url })
      else {
        await navigator.clipboard.writeText(url)
        announce(t('recipes.linkCopied'))
      }
    } catch (error) {
      // Dismissing the native share sheet is not an error.
      if (error instanceof DOMException && error.name === 'AbortError') return
      setShareError(errorMessage(error, t, 'publicShare.createError'))
    } finally {
      setSharing(false)
    }
  }, [recipe.id, recipe.title, sharing, shareUrl, t, announce])

  const handleStopShare = useCallback(async () => {
    if (stopping) return
    setStopping(true)
    setStopError(null)
    try {
      await revokePublicShare(recipe.id)
      setShareUrl(null)
      setShareExpiry(null)
      setConfirmingStop(false)
      toast.success(t('publicShare.stopped'), { timeout: 3000 })
    } catch {
      setStopError(t('publicShare.stopError'))
    } finally {
      setStopping(false)
    }
  }, [recipe.id, stopping, t])

  const handleCopyShare = useCallback(async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      announce(t('recipes.linkCopied'))
    } catch {
      setShareError(t('publicShare.copyError'))
    }
  }, [shareUrl, t, announce])

  return (
    <>
      <ShareRecipeDialogSurface
        open={open}
        onClose={onClose}
        shareUrl={shareUrl}
        shareExpiry={shareExpiry}
        sharing={sharing}
        shareError={shareError}
        onCreateShare={handleCreateShare}
        onCopyShare={handleCopyShare}
        onStopShare={() => {
          setStopError(null)
          setConfirmingStop(true)
        }}
      />
      <ConfirmDialog
        isOpen={open && confirmingStop}
        title={t('publicShare.stopTitle')}
        body={t('publicShare.stopBody')}
        confirmLabel={t('publicShare.stop')}
        error={stopError}
        busy={stopping}
        onConfirm={handleStopShare}
        onClose={() => setConfirmingStop(false)}
      />
    </>
  )
}

export default ShareRecipeDialog
