const R2_PUBLIC_URL =
  (import.meta as unknown as { env: Record<string, string> }).env
    .VITE_R2_PUBLIC_URL ?? ''

// Same-origin, so <img> requests carry the session cookie the proxy requires.
const PROXY_PATH = '/api/proxy/image'

export const PLACEHOLDER_URL = R2_PUBLIC_URL
  ? `${R2_PUBLIC_URL.replace(/\/$/, '')}/catering-item-placeholder-704x520.png`
  : ''

export const isR2Url = (url: string): boolean =>
  R2_PUBLIC_URL !== '' && url.startsWith(R2_PUBLIC_URL)

/** Widths the image proxy will resize to; anything else is rejected by the API. */
export const IMAGE_WIDTHS = [160, 320, 640, 1280] as const
export type ImageWidth = (typeof IMAGE_WIDTHS)[number]

const withWidth = (proxyPath: string, width: number): string =>
  `${proxyPath.replace(/([?&])w=\d+(&|$)/, (_m, lead: string, tail: string) => (tail ? lead : '')).replace(/[?&]$/, '')}&w=${width}`

/**
 * Same-origin URL to load `url` from. With `width`, the proxy returns a WebP resized to at most that
 * width (R2 URLs included); without it the original bytes are served as before.
 */
export const proxyUrl = (
  url: string | null | undefined,
  width?: ImageWidth
): string | null => {
  // Keep recipes imported before thumbnail storage was added visually complete
  // without needing to backfill their database rows.
  if (!url) return PLACEHOLDER_URL || null
  if (url === PLACEHOLDER_URL) return url
  // Already a proxy path, e.g. a signed one from a public share response.
  if (url.startsWith(PROXY_PATH)) {
    return width === undefined ? url : withWidth(url, width)
  }
  if (isR2Url(url) && width === undefined) return url

  const base = `${PROXY_PATH}?url=${encodeURIComponent(url)}`

  return width === undefined ? base : `${base}&w=${width}`
}

/** `srcset` value (`<url> 160w, <url> 320w`) for the given widths, or undefined when there is no image. */
export const buildSrcSet = (
  url: string | null | undefined,
  widths: readonly ImageWidth[]
): string | undefined => {
  if (!url || url === PLACEHOLDER_URL) return undefined

  return widths.map((w) => `${proxyUrl(url, w)} ${w}w`).join(', ')
}
