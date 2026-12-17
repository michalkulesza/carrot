// Must stay in sync with _UNSUPPORTED_SOCIAL_SUFFIXES in services/api/src/api/services/extraction_v2/production.py
// and the suffixes in apps/mobile/targets/share/UnsupportedHosts.swift. music.youtube.com is still blocked.
const UNSUPPORTED_HOST_SUFFIXES = [
  'facebook.com',
  'fb.watch',
  'music.youtube.com',
  'pinterest.com',
  'x.com',
  'twitter.com',
  'snapchat.com',
]

export const parseHttpUrl = (value: string): URL | null => {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : null
  } catch {
    return null
  }
}

export const extractSingleUrl = (text: string): string | null => {
  const trimmed = text.trim()
  if (!trimmed || /\s/.test(trimmed)) return null

  return parseHttpUrl(trimmed) ? trimmed : null
}

const getNormalizedHost = (url: string): string | null => {
  const parsed = parseHttpUrl(url.trim())

  return parsed ? parsed.hostname.toLowerCase().replace(/\.$/, '') : null
}

const hostMatchesSuffix = (host: string, suffix: string) => host === suffix || host.endsWith(`.${suffix}`)

export const isUnsupportedImportUrl = (url: string): boolean => {
  const host = getNormalizedHost(url)
  if (!host) return false

  return UNSUPPORTED_HOST_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix))
}

export type KnownSource = 'instagram' | 'tiktok' | 'youtube'

const KNOWN_SOURCE_SUFFIXES: [KnownSource, string[]][] = [
  ['instagram', ['instagram.com']],
  ['tiktok', ['tiktok.com']],
  ['youtube', ['youtube.com', 'youtu.be']],
]

export const getKnownImportSource = (url: string): KnownSource | null => {
  const host = getNormalizedHost(url)
  if (!host || hostMatchesSuffix(host, 'music.youtube.com')) return null

  const match = KNOWN_SOURCE_SUFFIXES.find(([, suffixes]) => suffixes.some((suffix) => hostMatchesSuffix(host, suffix)))

  return match ? match[0] : null
}
