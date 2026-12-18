import { Platform } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space } from '../../theme'

const SHEET_BOTTOM_PADDING = space.xl

// Space below a sheet's content, the same as at its sides. Sheets float above the screen edge, which already keeps that
// much clear of the iPhone home indicator. Android's navigation buttons are taller and cover the sheet, so they count.
export const useSheetBottomPadding = () => {
  const { bottom } = useSafeAreaInsets()

  return Platform.OS === 'android' ? Math.max(SHEET_BOTTOM_PADDING, bottom) : SHEET_BOTTOM_PADDING
}
