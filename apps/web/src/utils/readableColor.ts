// Household and member colours are user data, so text on them (or in them) cannot be checked
// ahead of time. These pure helpers pick text that reaches WCAG AA for normal text (4.5:1).

interface Rgb {
  r: number
  g: number
  b: number
}

export const MIN_TEXT_CONTRAST = 4.5
export const WHITE = '#ffffff'
/** The light theme's `--color-ink`: the dark text option on a light colour. */
export const DARK_INK = '#1c1c1e'
/** `--color-surface-page` per theme, which the translucent tinted header sits on. */
export const PAGE_BACKGROUND = { light: '#fbf8f4', dark: '#14100d' } as const
/** Alpha of the household tint behind the phone page header (`#rrggbb18`). */
export const HEADER_TINT_ALPHA = 0x18 / 255

const MAX_BACKGROUND_SHIFT = 0.3
const MAX_TEXT_SHIFT = 0.5
const STEP = 0.01

const parseHex = (value: string): Rgb | null => {
  const hex = value.trim().replace(/^#/, '')
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex
  if (!/^[0-9a-f]{6}$/i.test(full)) return null
  const n = parseInt(full, 16)

  return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 }
}

const toHex = ({ r, g, b }: Rgb) =>
  `#${[r, g, b]
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`

const luminance = ({ r, g, b }: Rgb) => {
  const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((channel) => {
    const c = channel / 255

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

const ratioOf = (a: Rgb, b: Rgb) => {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)

  return (hi + 0.05) / (lo + 0.05)
}

// Rounded to whole channels, so the ratio measured is the ratio of the colour that is painted.
const mix = (from: Rgb, to: Rgb, amount: number): Rgb => ({
  r: Math.round(from.r + (to.r - from.r) * amount),
  g: Math.round(from.g + (to.g - from.g) * amount),
  b: Math.round(from.b + (to.b - from.b) * amount),
})

const BLACK: Rgb = { r: 0, g: 0, b: 0 }
const WHITE_RGB: Rgb = { r: 255, g: 255, b: 255 }

/** WCAG contrast ratio of two `#rrggbb` colours; 1 if either cannot be read. */
export const contrastRatio = (first: string, second: string) => {
  const a = parseHex(first)
  const b = parseHex(second)

  return a && b ? ratioOf(a, b) : 1
}

/** `foreground` at `alpha` over an opaque `background`, as `#rrggbb`. */
export const compositeOver = (
  foreground: string,
  alpha: number,
  background: string
) => {
  const fg = parseHex(foreground)
  const bg = parseHex(background)
  if (!fg || !bg) return background

  return toHex(mix(bg, fg, alpha))
}

export interface TextOnColor {
  /** Text colour to use on `background`. */
  color: string
  /** The colour to paint: `background` itself, nudged only if neither white nor dark text reached AA. */
  background: string
}

/**
 * Text for a filled colour (an avatar, a tile): white or the dark ink, whichever contrasts more.
 * Mid-tone colours such as indigo `#6366f1` fall just short with either (4.46:1), so the fill is
 * darkened (or lightened, for dark text) by the smallest amount that reaches 4.5:1. The shift is
 * capped, and under 2% for every colour in the household palette.
 */
export const textOnColor = (background: string): TextOnColor => {
  const bg = parseHex(background)
  if (!bg) return { color: WHITE, background }

  const white = ratioOf(bg, WHITE_RGB)
  const dark = ratioOf(bg, parseHex(DARK_INK) as Rgb)
  const useWhite = white >= dark
  const color = useWhite ? WHITE : DARK_INK
  const text = parseHex(color) as Rgb
  if (Math.max(white, dark) >= MIN_TEXT_CONTRAST) return { color, background }

  const toward = useWhite ? BLACK : WHITE_RGB
  for (
    let amount = STEP / 2;
    amount <= MAX_BACKGROUND_SHIFT;
    amount += STEP / 2
  ) {
    const shifted = mix(bg, toward, amount)
    if (ratioOf(shifted, text) >= MIN_TEXT_CONTRAST)
      return { color, background: toHex(shifted) }
  }

  return { color, background }
}

/**
 * A colour for text written in `color` on `background` (both opaque `#rrggbb`). Returns `color`
 * itself when it already reaches `minimum`; otherwise it is darkened (on a light background) or
 * lightened (on a dark one) in small steps. Returns `null` when that would change it too much to
 * still look like the colour: the caller then falls back to `ink-secondary`.
 */
export const readableColorOn = (
  color: string,
  background: string,
  minimum = MIN_TEXT_CONTRAST
): string | null => {
  const fg = parseHex(color)
  const bg = parseHex(background)
  if (!fg || !bg) return null
  if (ratioOf(fg, bg) >= minimum) return toHex(fg)

  const toward = luminance(bg) > 0.18 ? BLACK : WHITE_RGB
  for (let amount = STEP; amount <= MAX_TEXT_SHIFT; amount += STEP) {
    const shifted = mix(fg, toward, amount)
    if (ratioOf(shifted, bg) >= minimum) return toHex(shifted)
  }

  return null
}

export interface TintedNameColors {
  /** Text colour on the tinted header in the light theme; `null` means use ink-secondary. */
  light: string | null
  dark: string | null
}

/**
 * The household name written in the household's own colour on the phone page header, whose
 * background is that colour at ~9% over the page. One colour per theme.
 */
export const householdNameColors = (color: string): TintedNameColors => {
  const tinted = (page: string) => compositeOver(color, HEADER_TINT_ALPHA, page)

  return {
    light: readableColorOn(color, tinted(PAGE_BACKGROUND.light)),
    dark: readableColorOn(color, tinted(PAGE_BACKGROUND.dark)),
  }
}

/** Inline style for a filled tile in a user's colour: the fill plus readable text on it. */
export const colorTileStyle = (fill: string) => {
  const { color, background } = textOnColor(fill)

  return { backgroundColor: background, color }
}
