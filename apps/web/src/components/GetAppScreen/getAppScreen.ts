import { isForcedLightPath } from '../../theme'

export const GET_APP_DISMISSED_KEY = 'carrot-get-app-dismissed'

// Links to the App Store main page until the app has its own listing.
export const APP_STORE_URL = 'https://www.apple.com/app-store/'

// Full-screen photo behind the card (design: auth-photo-2.jpg, optimised copy). null falls back to a gradient.
export const GET_APP_PHOTO_SRC: string | null = '/get-app/phone-photo.jpg'

// Matches Tailwind's `md` breakpoint (768px).
export const PHONE_MEDIA_QUERY = '(max-width: 767.98px)'

export const shouldShowGetApp = (pathname: string, dismissed: boolean) =>
  !dismissed && !isForcedLightPath(pathname)

export const readGetAppDismissed = (): boolean => {
  try {
    return localStorage.getItem(GET_APP_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export const writeGetAppDismissed = () => {
  try {
    localStorage.setItem(GET_APP_DISMISSED_KEY, '1')
  } catch {
    // Storage can be unavailable (private mode); W1 stays dismissed for this visit only.
  }
}
