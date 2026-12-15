import { Platform } from 'react-native'
import { ExtensionStorage } from '@bacons/apple-targets'
import { Directory, File, Paths } from 'expo-file-system'
import { APP_GROUP_ID } from './appIdentity'

const PENDING_KEY = 'pendingShareImports'
const OWNER_KEY = 'pendingShareImportsOwner'
const IMAGES_DIR = 'PendingShareImages'

export interface PendingShareImport {
  kind: 'url' | 'text' | 'image'
  url?: string
  text?: string
  imageFile?: string
  idempotencyKey: string
  createdAt: string
}

const storage = Platform.OS === 'ios' ? new ExtensionStorage(APP_GROUP_ID) : null

const getImagesDirectory = (): Directory | null => {
  const container = Paths.appleSharedContainers?.[APP_GROUP_ID]
  return container ? new Directory(container, IMAGES_DIR) : null
}

const normalizePendingShareImport = (value: unknown): PendingShareImport | null => {
  if (!value || typeof value !== 'object') return null

  const item = value as Record<string, unknown>
  if (typeof item.idempotencyKey !== 'string') return null

  const kind = item.kind ?? 'url'
  const createdAt = typeof item.createdAt === 'string' ? item.createdAt : ''
  const base = { idempotencyKey: item.idempotencyKey, createdAt }

  if (kind === 'url' && typeof item.url === 'string') return { ...base, kind, url: item.url }
  if (kind === 'text' && typeof item.text === 'string') return { ...base, kind, text: item.text }
  if (kind === 'image' && typeof item.imageFile === 'string') return { ...base, kind, imageFile: item.imageFile }

  return null
}

const deleteImageFiles = (items: PendingShareImport[]): void => {
  const directory = getImagesDirectory()
  if (!directory) return

  for (const item of items) {
    if (!item.imageFile) continue

    try {
      const file = new File(directory, item.imageFile)
      if (file.exists) file.delete()
    } catch {}
  }
}

export const readPendingShareImageBase64 = async (item: PendingShareImport): Promise<string | null> => {
  const directory = getImagesDirectory()
  if (!directory || !item.imageFile) return null

  try {
    const file = new File(directory, item.imageFile)
    return file.exists ? await file.base64() : null
  } catch {
    return null
  }
}

export const readPendingShareImports = (): PendingShareImport[] => {
  const raw = storage?.get(PENDING_KEY)
  if (!raw) return []

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed.map(normalizePendingShareImport).filter((item): item is PendingShareImport => item !== null)
  } catch {
    return []
  }
}

export const removePendingShareImports = (idempotencyKeys: string[]): void => {
  if (!storage || idempotencyKeys.length === 0) return

  const removed = new Set(idempotencyKeys)
  const items = readPendingShareImports()
  const remaining = items.filter((item) => !removed.has(item.idempotencyKey))

  deleteImageFiles(items.filter((item) => removed.has(item.idempotencyKey)))

  if (remaining.length === 0) {
    storage.remove(PENDING_KEY)
    return
  }

  storage.set(PENDING_KEY, remaining as unknown as Record<string, string>[])
}

export const clearPendingShareImports = (): void => {
  storage?.remove(PENDING_KEY)

  try {
    const directory = getImagesDirectory()
    if (directory?.exists) directory.delete()
  } catch {}
}

// The extension can't tell whose session expired, so links queued then belong to the last signed-in user.
export const claimPendingShareImports = (userId: string): void => {
  if (!storage) return

  const previousOwner = storage.get(OWNER_KEY)
  if (previousOwner && previousOwner !== userId) clearPendingShareImports()

  storage.set(OWNER_KEY, userId)
}
