import { useCallback, useId, useRef, useState } from 'react'
import { AnimatePresence, useIsPresent } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { toast } from '@heroui/react'
import { createPublicShare, revokePublicShare } from '../../api/client'
import { useAnnounce } from '../../hooks/useAnnounce'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { FIELD_FOCUS_RING, FOCUS_RING } from '../../utils/focusRing'
import ConfirmDialog from '../ConfirmDialog'
import PopupSurface from '../PopupSurface'

interface ShareRecipeDialogProps {
  recipe: RecipeOut
  open: boolean
  onClose: () => void
}

interface SurfaceProps {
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
  onClose,
  shareUrl,
  shareExpiry,
  sharing,
  shareError,
  onCreateShare,
  onCopyShare,
  onStopShare,
}: SurfaceProps) => {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const isPresent = useIsPresent()
  useDialogFocus(dialogRef, { isOpen: isPresent, onClose })

  return (
    <PopupSurface
      ref={dialogRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <PopupSurface className="w-full max-w-sm rounded-xl bg-surface-raised p-5 shadow-xl">
        <h2 id={titleId} className="text-subtitle font-semibold">
          {t('publicShare.title')}
        </h2>
        <p className="mt-2 text-sm text-ink-secondary">
          {t('publicShare.description')}
        </p>
        {shareError && (
          <p role="alert" className="mt-3 text-sm text-danger-ink">
            {shareError}
          </p>
        )}
        {shareUrl && (
          <input
            readOnly
            value={shareUrl}
            aria-label={t('publicShare.link')}
            onFocus={(event) => event.currentTarget.select()}
            className={`mt-3 w-full rounded border p-2 text-input md:text-xs ${FIELD_FOCUS_RING}`}
          />
        )}
        {shareExpiry && (
          <p className="mt-2 text-xs text-ink-secondary">
            {t('publicShare.expires', {
              date: new Date(shareExpiry).toLocaleDateString(),
            })}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onStopShare}
            className={`mr-auto rounded px-3 py-2 text-sm text-danger-ink hover:bg-control cursor-pointer transition-colors motion-reduce:transition-none ${FOCUS_RING}`}
          >
            {t('publicShare.stop')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`rounded px-3 py-2 text-sm ${FOCUS_RING}`}
          >
            {t('common.close')}
          </button>
          {shareUrl && !navigator.share ? (
            <button
              type="button"
              onClick={onCopyShare}
              className={`rounded bg-action px-3 py-2 text-sm text-action-foreground ${FOCUS_RING}`}
            >
              {t('publicShare.copy')}
            </button>
          ) : (
            <button
              type="button"
              aria-disabled={sharing || undefined}
              onClick={onCreateShare}
              className={`rounded bg-action px-3 py-2 text-sm text-action-foreground aria-disabled:opacity-60 ${FOCUS_RING}`}
            >
              {sharing ? t('common.loading') : t('publicShare.share')}
            </button>
          )}
        </div>
      </PopupSurface>
    </PopupSurface>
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
      setShareError(
        error instanceof Error ? error.message : t('publicShare.createError')
      )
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
    <AnimatePresence>
      {open && (
        <ShareRecipeDialogSurface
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
      )}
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
    </AnimatePresence>
  )
}

export default ShareRecipeDialog
