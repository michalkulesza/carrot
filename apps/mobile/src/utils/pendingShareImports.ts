import { Platform } from 'react-native'
import { ExtensionStorage } from '@bacons/apple-targets'
import { Directory, File, Paths } from 'expo-file-system'
import { APP_GROUP_ID } from './appIdentity'

const PENDING_KEY = 'pendingShareImports'
const OWNER_KEY = 'pendingShareImportsOwner'
const IMAGES_DIR = 'PendingShareImages'
const PAGES_DIR = 'PendingSharePages'
// Bodies of the extension's own uploads, named after the share. See targets/share/PendingUploadStore.swift.
const UPLOADS_DIR = 'PendingShareUploads'
const MAX_PAGE_AGE_MS = 7 * 24 * 60 * 60 * 1000

export interface PendingShareImport {
  kind: 'url' | 'text' | 'image'
  url?: string
  text?: string
  imageFile?: string
  pageFile?: string
  idempotencyKey: string
  createdAt: string
}

const storage = Platform.OS === 'ios' ? new ExtensionStorage(APP_GROUP_ID) : null

const getSharedDirectory = (name: string): Directory | null => {
  const container = Paths.appleSharedContainers?.[APP_GROUP_ID]
  return container ? new Directory(container, name) : null
}

const normalizePendingShareImport = (value: unknown): PendingShareImport | null => {
  if (!value || typeof value !== 'object') return null

  const item = value as Record<string, unknown>
  if (typeof item.idempotencyKey !== 'string') return null

  const kind = item.kind ?? 'url'
  const createdAt = typeof item.createdAt === 'string' ? item.createdAt : ''
  const base = { idempotencyKey: item.idempotencyKey, createdAt }

  if (kind === 'url' && typeof item.url === 'string') {
    return { ...base, kind, url: item.url, ...(typeof item.pageFile === 'string' ? { pageFile: item.pageFile } : {}) }
  }
  if (kind === 'text' && typeof item.text === 'string') return { ...base, kind, text: item.text }
  if (kind === 'image' && typeof item.imageFile === 'string') return { ...base, kind, imageFile: item.imageFile }

  return null
}

const deleteSharedFile = (directoryName: string, fileName: string | undefined): void => {
  const directory = getSharedDirectory(directoryName)
  if (!directory || !fileName) return

  try {
    const file = new File(directory, fileName)
    if (file.exists) file.delete()
  } catch {}
}

const deleteSharedDirectory = (name: string): void => {
  try {
    const directory = getSharedDirectory(name)
    if (directory?.exists) directory.delete()
  } catch {}
}

const deleteItemFiles = (items: PendingShareImport[]): void => {
  for (const item of items) {
    deleteSharedFile(IMAGES_DIR, item.imageFile)
    deleteSharedFile(PAGES_DIR, item.pageFile)
    deleteSharedFile(UPLOADS_DIR, `${item.idempotencyKey}.json`)
  }
}

export const readPendingShareImageBase64 = async (item: PendingShareImport): Promise<string | null> => {
  const directory = getSharedDirectory(IMAGES_DIR)
  if (!directory || !item.imageFile) return null

  try {
    const file = new File(directory, item.imageFile)
    return file.exists ? await file.base64() : null
  } catch {
    return null
  }
}

/** The page shared with a queued link. Null when there is none, it is too old or the extension dropped it to save space. */
export const readPendingSharePageHtml = async (item: PendingShareImport): Promise<string | null> => {
  const directory = getSharedDirectory(PAGES_DIR)
  if (!directory || !item.pageFile) return null
  if (Date.now() - Date.parse(item.createdAt) > MAX_PAGE_AGE_MS) return null

  try {
    const file = new File(directory, item.pageFile)
    return file.exists ? await file.text() : null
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

  deleteItemFiles(items.filter((item) => removed.has(item.idempotencyKey)))

  if (remaining.length === 0) {
    storage.remove(PENDING_KEY)
    return
  }

  storage.set(PENDING_KEY, remaining as unknown as Record<string, string>[])
}

export const clearPendingShareImports = (): void => {
  storage?.remove(PENDING_KEY)
  deleteSharedDirectory(IMAGES_DIR)
  deleteSharedDirectory(PAGES_DIR)
  deleteSharedDirectory(UPLOADS_DIR)
}

// The extension can't tell whose session expired, so links queued then belong to the last signed-in user.
export const claimPendingShareImports = (userId: string): void => {
  if (!storage) return

  const previousOwner = storage.get(OWNER_KEY)
  if (previousOwner && previousOwner !== userId) clearPendingShareImports()

  storage.set(OWNER_KEY, userId)
}
