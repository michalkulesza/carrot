import { Linking, Platform } from 'react-native'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'

// x-safari-http(s):// opens Safari itself. A normal link opens the default browser or the site's own app, and neither
// can share the page with us. Apple doesn't document the scheme, so the normal link stays as the fallback.
const toSafariUrl = (url: string): string => url.replace(/^https?/i, (scheme) => `x-safari-${scheme.toLowerCase()}`)

/** Opens an http(s) page in Safari; rejects when the URL is unsafe or nothing could open it. */
export const openInSafari = async (url: string | null): Promise<void> => {
  const safeUrl = safeHttpUrl(url)
  if (!safeUrl) throw new Error('Unsafe URL')

  if (Platform.OS === 'ios') {
    try {
      await Linking.openURL(toSafariUrl(safeUrl))
      return
    } catch {
      // Fall through to the normal link.
    }
  }

  await Linking.openURL(safeUrl)
}
