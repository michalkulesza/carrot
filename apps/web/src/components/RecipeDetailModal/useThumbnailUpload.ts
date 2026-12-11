import { useCallback, useRef, useState } from 'react'
import { uploadThumbnail } from '../../api/client'

/** Hidden file input + upload state for replacing a recipe's thumbnail. */
export const useThumbnailUpload = (
  recipeId: string | undefined,
  onUploaded: (url: string) => void
) => {
  const [imgUploading, setImgUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleThumbnailFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file || !recipeId) return
      setImgUploading(true)
      try {
        const result = await uploadThumbnail(file, recipeId)
        onUploaded(result.url)
      } catch {
        // keep existing thumbnail on failure
      } finally {
        setImgUploading(false)
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    },
    [recipeId, onUploaded]
  )

  return { imgUploading, fileInputRef, handleThumbnailFile }
}
