import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEY = 'browse-view:v1'

export type BrowseView = 'list' | 'grid'

export const DEFAULT_BROWSE_VIEW: BrowseView = 'list'

const isBrowseView = (value: unknown): value is BrowseView => value === 'list' || value === 'grid'

export const readBrowseView = async (): Promise<BrowseView> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY)

    return isBrowseView(raw) ? raw : DEFAULT_BROWSE_VIEW
  } catch {
    return DEFAULT_BROWSE_VIEW
  }
}

export const writeBrowseView = async (view: BrowseView): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, view)
  } catch {}
}
