import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { getRateLimitMessage, isTimeoutError } from '@carrot/shared/api/errors'
import { uploadThumbnail } from '../../api/client'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

/** Hidden file input + upload state for replacing a recipe's thumbnail. */
export const useThumbnailUpload = (
  recipeId: string | undefined,
  onUploaded: (url: string) => void
) => {
  const { t } = useTranslation()
  const uploadingRef = useRef(false)
  const [imgUploading, setImgUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleThumbnailFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      const input = e.target
      if (!file || !recipeId || uploadingRef.current) {
        input.value = ''

        return
      }
      if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
        toast.danger(t('common.photoWrongType'), { timeout: 4000 })
        input.value = ''

        return
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.danger(t('common.photoTooLarge'), { timeout: 4000 })
        input.value = ''

        return
      }
      uploadingRef.current = true
      setImgUploading(true)
      try {
        const result = await uploadThumbnail(file, recipeId)
        onUploaded(result.url)
      } catch (err) {
        // keep existing thumbnail on failure
        const rateLimit = getRateLimitMessage(err)
        toast.danger(
          rateLimit
            ? t(rateLimit.key, rateLimit.params)
            : isTimeoutError(err)
              ? t('common.requestTimedOut')
              : t('common.uploadFailed'),
          { timeout: 4000 }
        )
      } finally {
        uploadingRef.current = false
        setImgUploading(false)
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    },
    [recipeId, onUploaded, t]
  )

  return { imgUploading, fileInputRef, handleThumbnailFile }
}
