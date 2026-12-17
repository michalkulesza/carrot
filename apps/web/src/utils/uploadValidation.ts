const MB = 1024 * 1024

/** Matches the API's CSV import limit. */
export const MAX_CSV_BYTES = 5 * MB
/** The API accepts photos up to 8 MB after our downscale. */
export const MAX_PHOTO_UPLOAD_BYTES = 8 * MB
/** Larger originals are refused outright (a downscale would still need to decode them). */
export const MAX_PHOTO_INPUT_BYTES = 30 * MB
const MAX_PHOTO_EDGE = 2000
const JPEG_QUALITY = 0.85

const CSV_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
  '',
])
const PHOTO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])
const HEIC_TYPES = new Set(['image/heic', 'image/heif'])

export type UploadRejection = 'type' | 'size'

export const validateCsvFile = (file: File): UploadRejection | null => {
  if (!file.name.toLowerCase().endsWith('.csv')) return 'type'
  if (!CSV_MIME_TYPES.has(file.type)) return 'type'
  if (file.size > MAX_CSV_BYTES) return 'size'

  return null
}

export const validatePhotoFile = (file: File): UploadRejection | null => {
  if (!PHOTO_MIME_TYPES.has(file.type)) return 'type'
  if (file.size > MAX_PHOTO_INPUT_BYTES) return 'size'

  return null
}

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const dataUrl = reader.result as string
      resolve(dataUrl.slice(dataUrl.indexOf(',') + 1))
    }
    reader.readAsDataURL(blob)
  })

const downscaleToJpeg = async (file: File): Promise<Blob | null> => {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(
      1,
      MAX_PHOTO_EDGE / Math.max(bitmap.width, bitmap.height)
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return null
    // JPEG has no alpha: paint white so transparent PNGs don't turn black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    )
  } finally {
    bitmap.close()
  }
}

export interface PreparedPhoto {
  base64: string
  mimeType: string
}

/**
 * Downscales the photo to at most ~2000 px on the long edge as JPEG. HEIC can't be decoded by most
 * browsers, so it (and anything that fails to decode) is sent as-is when it fits the server limit.
 * Throws `'size'` when the result is still too large.
 */
export const preparePhotoForUpload = async (
  file: File
): Promise<PreparedPhoto> => {
  let blob: Blob = file
  let mimeType = file.type || 'image/jpeg'

  if (!HEIC_TYPES.has(file.type)) {
    try {
      const resized = await downscaleToJpeg(file)
      if (resized && resized.size < file.size) {
        blob = resized
        mimeType = 'image/jpeg'
      }
    } catch {
      // Undecodable here; fall back to the original bytes.
    }
  }

  if (blob.size > MAX_PHOTO_UPLOAD_BYTES) throw new Error('size')

  return { base64: await blobToBase64(blob), mimeType }
}
