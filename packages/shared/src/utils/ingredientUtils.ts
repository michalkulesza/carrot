import { UNITS } from '../types'
import type { MealPlanEntry } from '../types'

export interface StructuredIngredient {
  qty: string
  unit: string
  name: string
}

export const parseIngredient = (s: string): StructuredIngredient => {
  const trimmed = (s ?? '').trim()
  if (!trimmed) return { qty: '', unit: '', name: '' }
  const parts = trimmed.split(/\s+/)
  let idx = 0
  let qty = ''
  if (parts[idx] && /^[\d¼½¾⅓⅔⅛⅜⅝⅞.,/]+$/.test(parts[idx])) {
    qty = parts[idx++]
    if (
      /^\d+(?:[.,]\d+)?$/.test(qty) &&
      parts[idx] &&
      /^(?:\d+[\/⁄]\d+|[¼½¾⅓⅔⅛⅜⅝⅞])$/.test(parts[idx])
    ) {
      qty += ` ${parts[idx++]}`
    }
  }
  let unit = ''
  if (parts[idx] && (UNITS as readonly string[]).includes(parts[idx].toLowerCase())) {
    unit = parts[idx++].toLowerCase()
  }
  return { qty, unit, name: parts.slice(idx).join(' ') }
}

export const serializeIngredient = (ing: StructuredIngredient): string =>
  [ing.qty, ing.unit, ing.name].filter(Boolean).join(' ')

export const FRACTION_OPTIONS = ['1/8', '1/4', '1/3', '3/8', '1/2', '5/8', '2/3', '3/4', '7/8'] as const
export const DECIMAL_OPTIONS = ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9'] as const
export const QUANTITY_REMAINDER_OPTIONS = ['0', ...FRACTION_OPTIONS, ...DECIMAL_OPTIONS] as const

const UNICODE_FRACTIONS: Record<string, string> = {
  '¼': '1/4', '½': '1/2', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
}

const fractionValue = (fraction: string): number => {
  const [numerator, denominator] = fraction.split('/').map(Number)

  return numerator / denominator
}

const remainderValue = (remainder: string): number =>
  remainder.includes('/') ? fractionValue(remainder) : Number(remainder)

const closestRemainder = (value: number, preferDecimal: boolean): string => {
  const options = preferDecimal
    ? [...DECIMAL_OPTIONS, ...FRACTION_OPTIONS, '0']
    : [...FRACTION_OPTIONS, ...DECIMAL_OPTIONS, '0']

  return options.reduce((closest, option) =>
    Math.abs(remainderValue(option) - value) < Math.abs(remainderValue(closest) - value)
      ? option
      : closest,
  )
}

export const parseQtyParts = (qty: string): { whole: number; remainder: string } => {
  const normalizedQty = (qty ?? '').trim()
  const decimalMatch = normalizedQty.match(/^(\d+)(?:[.,](\d+))?$/)

  if (decimalMatch) {
    const whole = parseInt(decimalMatch[1], 10)
    const decimalPart = decimalMatch[2]

    if (!decimalPart) return { whole, remainder: '0' }

    return {
      whole,
      remainder: closestRemainder(Number(`0.${decimalPart}`), true),
    }
  }

  const parts = normalizedQty.split(/\s+/)
  let whole = 0
  let remainder = '0'

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      whole = parseInt(part, 10)
      continue
    }

    const normalizedPart = UNICODE_FRACTIONS[part] ?? part

    if ((FRACTION_OPTIONS as readonly string[]).includes(normalizedPart)) {
      remainder = normalizedPart
    }
  }

  return { whole, remainder }
}

export const serializeQtyParts = (
  whole: number,
  remainder: string,
  decimalSeparator: '.' | ',',
): string => {
  if (remainder === '0') return whole > 0 ? String(whole) : ''

  if ((DECIMAL_OPTIONS as readonly string[]).includes(remainder)) {
    const decimal = (whole + Number(remainder)).toFixed(1)

    return decimalSeparator === ',' ? decimal.replace('.', ',') : decimal
  }

  return whole > 0 ? `${whole} ${remainder}` : remainder
}

// Grammar (whitespace trimmed; empty is valid):
//   quantity := part ( ( "-" | "–" | "—" | " to " ) part )*
//   part     := mixed | fraction | decimal | integer | integer? unicode-fraction
//   mixed    := integer " " fraction | integer " " unicode-fraction
//   fraction := integer "/" integer   (denominator > 0; "⁄" also accepted as the slash)
//   decimal  := integer? ("." | ",") integer
const QTY_RANGE_SEPARATOR = /\s*[–—-]\s*|\s+to\s+/i
const QTY_UNICODE_FRACTION = '[¼½¾⅓⅔⅛⅜⅝⅞]'
const QTY_PART = new RegExp(
  String.raw`^(?:\d*[.,]\d+|\d+(?:\s+(?:(\d+)[/⁄](\d+)|${QTY_UNICODE_FRACTION}))?|(\d+)[/⁄](\d+)|\d*${QTY_UNICODE_FRACTION})$`,
)

const isValidQuantityPart = (part: string): boolean => {
  const match = QTY_PART.exec(part)
  if (!match) return false
  const denominator = match[2] ?? match[4]

  return denominator === undefined || Number(denominator) > 0
}

export const isValidQuantity = (qty: string): boolean => {
  const trimmed = (qty ?? '').trim()
  if (!trimmed) return true

  return trimmed.split(QTY_RANGE_SEPARATOR).every(isValidQuantityPart)
}

// The numeric value of a valid quantity (first number of a range); null when empty, invalid or not > 0.
export const parseQuantityNumber = (qty: string): number | null => {
  if (!qty.trim() || !isValidQuantity(qty)) return null
  const first = qty.trim().split(QTY_RANGE_SEPARATOR)[0].replace(',', '.')
  let total = 0
  for (const part of first.split(/\s+/)) {
    const unicode = UNICODE_FRACTIONS[part.slice(-1)]
    const text = unicode ? part.slice(0, -1) : part
    if (text) {
      const fraction = text.match(/^(\d+)[/⁄](\d+)$/)
      total += fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(text)
    }
    if (unicode) total += fractionValue(unicode)
  }

  return total > 0 && Number.isFinite(total) ? total : null
}

const LEADING_BRACKET = /^\((\d+(?:[.,]\d+)?)(\s*)(ml|g)\)(\s*)/i

const roundBracketAmount = (value: number): number =>
  value >= 20 ? Math.round(value / 5) * 5 : Math.round(value)

// Scales a leading metric equivalent such as "(60ml) mirin" by toQty / fromQty, keeping its spacing and unit style.
// Returns the name unchanged when it has no such bracket, either quantity is invalid or not > 0, or the ratio is 1.
export const scaleBracketedEquivalent = (name: string, fromQty: string, toQty: string): string => {
  const match = LEADING_BRACKET.exec(name)
  const from = parseQuantityNumber(fromQty)
  const to = parseQuantityNumber(toQty)
  if (!match || from === null || to === null || from === to) return name

  const amount = Number(match[1].replace(',', '.')) * (to / from)
  const scaled = Math.max(1, roundBracketAmount(amount))

  return `(${scaled}${match[2]}${match[3]})${match[4]}${name.slice(match[0].length)}`
}

// Removes a leading metric equivalent such as "(60ml) " (and the space after it).
export const stripBracketedEquivalent = (name: string): string => name.replace(LEADING_BRACKET, '')

export const displayIngredient = (s: string): string => {
  const parsed = parseIngredient(s)
  if (!parsed.unit) return s
  return serializeIngredient(parsed)
}

const quantityValue = (quantity: string): number => {
  const normalized = quantity.trim().replace(',', '.')
  const mixedFraction = normalized.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixedFraction) {
    const denominator = Number(mixedFraction[3])
    return denominator ? Number(mixedFraction[1]) + Number(mixedFraction[2]) / denominator : 0
  }

  const fraction = normalized.match(/^(\d+)\/(\d+)$/)
  if (fraction) {
    const denominator = Number(fraction[2])
    return denominator ? Number(fraction[1]) / denominator : 0
  }

  const value = Number(normalized)
  return Number.isFinite(value) ? value : 0
}

export const getIngredientQuantityCount = (qty: string): number =>
  Math.max(...qty.split(/\s*[–—-]\s*/).map(quantityValue), 0)

export const displayIngredientWithLocalizedUnit = (
  s: string,
  translateUnit: (unit: string, qty: string) => string,
): string => {
  const trimmed = (s ?? '').trim()
  const quantityRange = trimmed.match(
    /^(\d+(?:[.,]\d+)?\s*[–—-]\s*\d+(?:[.,]\d+)?)\s+(.+)$/,
  )
  if (quantityRange) {
    const rangedIngredient = parseIngredient(`1 ${quantityRange[2]}`)
    if (rangedIngredient.unit) {
      return [
        quantityRange[1],
        translateUnit(rangedIngredient.unit, quantityRange[1]),
        rangedIngredient.name,
      ]
        .filter(Boolean)
        .join(' ')
    }
  }

  const parsed = parseIngredient(s)
  if (!parsed.unit) return displayIngredient(s)

  return [parsed.qty, translateUnit(parsed.unit, parsed.qty), parsed.name]
    .filter(Boolean)
    .join(' ')
}

export interface AggregatedIngredient {
  key: string
  name: string
  qtySummary: string
}

const parseIngStr = (raw: string): { qty: string; name: string } => {
  const clean = raw.replace(/\(.*?\)/g, '').trim()
  const parts = clean.split(/\s+/)
  let idx = 0
  let qty = ''
  if (parts[idx] && /^[\d¼½¾⅓⅔⅛⅜⅝⅞.,/]+$/.test(parts[idx])) {
    qty = parts[idx++]
  }
  if (parts[idx] && parts[idx].length <= 6 && /^[a-z]+$/.test(parts[idx])) {
    qty = [qty, parts[idx++]].filter(Boolean).join(' ')
  }
  return { qty, name: parts.slice(idx).join(' ') }
}

export const aggregateIngredients = (entries: MealPlanEntry[]): AggregatedIngredient[] => {
  const map = new Map<string, { qty: string[]; name: string }>()
  for (const entry of entries) {
    if (!entry.recipe) continue
    for (const component of entry.recipe.components) {
      for (const ingStr of component.ingredients) {
        if (!ingStr.trim()) continue
        const { qty, name } = parseIngStr(ingStr)
        if (!name) continue
        const normalised = name.toLowerCase()
        const existing = map.get(normalised)
        if (existing) {
          if (qty) existing.qty.push(qty)
        } else {
          map.set(normalised, { qty: qty ? [qty] : [], name })
        }
      }
    }
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { name, qty }]) => ({
      key,
      name,
      qtySummary: qty.join(', '),
    }))
}
