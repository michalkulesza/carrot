import { parseHttpUrl } from './importSource'

/** Returns the trimmed URL only when it is a valid http(s) URL; anything else (javascript:, data:, junk) yields null. */
export const safeHttpUrl = (url: string | null | undefined): string | null => {
  if (!url) return null
  const trimmed = url.trim()

  return parseHttpUrl(trimmed) ? trimmed : null
}
