export const PREVIEW_PARAM = 'preview'

/** Numbers taken from the R4 artboard (1440px wide). */
export const PREVIEW_LAYOUT = {
  /** Sidebar width while a preview is open (icon rail); 256 when closed. */
  sidebarRailPx: 72,
  /** Width of the compact list while a preview is open. */
  listWidthPx: 400,
  /** Narrowest the panel content is laid out at, while its width animates. */
  contentMinWidthPx: 560,
  /** Panel width, list width and content slide all use this curve. */
  ease: [0.22, 0.8, 0.2, 1] as [number, number, number, number],
  widthSeconds: 0.5,
  fadeSeconds: 0.4,
  fadeDelaySeconds: 0.08,
  slideOffsetPx: 40,
} as const

export const readPreviewId = (search: string): string | null => {
  const id = new URLSearchParams(search).get(PREVIEW_PARAM)

  return id ? id : null
}

/** Returns the new search string (with a leading `?`, or empty), keeping every other param. */
export const withPreviewId = (search: string, id: string | null): string => {
  const params = new URLSearchParams(search)
  if (id) params.set(PREVIEW_PARAM, id)
  else params.delete(PREVIEW_PARAM)
  const query = params.toString()

  return query ? `?${query}` : ''
}

export const siteFromUrl = (url: string | null | undefined): string | null => {
  if (!url) return null
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')

    return host || null
  } catch {
    return null
  }
}

export const formatGrams = (
  value: number | null | undefined,
  t: (key: string, options: { value: string }) => string,
  locale: string
): string | null =>
  value == null
    ? null
    : t('recipes.gramsValue', {
        value: new Intl.NumberFormat(locale, {
          maximumFractionDigits: 0,
        }).format(value),
      })

/** Escape closes the preview unless a menu/modal/popover is open (it handles the key first) or the key was already handled. */
export const shouldClosePreviewOnEscape = (
  e: Pick<KeyboardEvent, 'key' | 'defaultPrevented'>,
  doc: Pick<Document, 'querySelector'>,
  blocked: boolean
): boolean =>
  e.key === 'Escape' &&
  !e.defaultPrevented &&
  !blocked &&
  doc.querySelector('[role="dialog"], [role="menu"], [role="alertdialog"]') ===
    null
