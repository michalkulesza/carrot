const R2_PUBLIC_URL =
  (import.meta as unknown as { env: Record<string, string> }).env
    .VITE_R2_PUBLIC_URL ?? ''

// Same-origin, so <img> requests carry the session cookie the proxy requires.
const PROXY_PATH = '/api/proxy/image'

export const PLACEHOLDER_URL =R2_PUBLIC_URL
  ? `${R2_PUBLIC_URL.replace(/\/$/, '')}/catering-item-placeholder-704x520.png`
  : ''

export const isR2Url = (url: string): boolean =>
  R2_PUBLIC_URL !== '' && url.startsWith(R2_PUBLIC_URL)

export const proxyUrl = (url: string | null | undefined): string | null => {
  // Keep recipes imported before thumbnail storage was added visually complete
  // without needing to backfill their database rows.
  if (!url) return PLACEHOLDER_URL || null
  if (isR2Url(url)) return url
  // Already a proxy path, e.g. a signed one from a public share response.
  if (url.startsWith(PROXY_PATH)) return url

  return `${PROXY_PATH}?url=${encodeURIComponent(url)}`
}
