import type { IngredientConversion, StatedEquivalent } from '../types'
import { decimalSeparatorFor, formatQuantity } from './ingredientScaling'
import { parseQuantityNumber, type StructuredIngredient } from './ingredientUtils'
import { roundCoarseAmount } from './unitConversions'

// Millilitres per volume unit. A ratio stated per cup is rescaled through ml.
const DEFAULT_CUP_ML = 236.6
const VOLUME_ML: Record<string, number> = {
  cup: DEFAULT_CUP_ML,
  tbsp: 14.79,
  tsp: 4.93,
  floz: 29.57,
  'fl oz': 29.57,
  ml: 1,
  cl: 10,
  l: 1000,
}

const volumeMl = (unit: string, cupMl: number): number | null => {
  const key = unit.trim().toLowerCase()
  if (key === 'cup') return cupMl

  return VOLUME_ML[key] ?? null
}

export const isVolumeUnit = (unit: string): boolean => volumeMl(unit, DEFAULT_CUP_ML) !== null

const roundRatio = (value: number): number => Math.round(value * 1000) / 1000

// The same ratio per `toUnit`: 1 cup = 120 ml becomes 1 tbsp = 7.5 ml. Null when either unit is not a volume unit.
export const rescaleStatedEquivalent = (
  equivalent: StatedEquivalent,
  toUnit: string,
  cupMl: number = DEFAULT_CUP_ML,
): StatedEquivalent | null => {
  const from = volumeMl(equivalent.per_unit, cupMl)
  const to = volumeMl(toUnit, cupMl)
  if (from === null || to === null) return null

  return { ...equivalent, per_unit: toUnit.trim().toLowerCase(), amount: roundRatio((equivalent.amount * to) / from) }
}

// Words that describe an ingredient without changing which ingredient it is.
const DESCRIPTOR_WORDS = new Set([
  'unsalted', 'salted', 'melted', 'softened', 'chopped', 'diced', 'sliced', 'minced', 'grated', 'fresh', 'freshly',
  'ground', 'large', 'medium', 'small', 'ripe', 'frozen', 'cold', 'warm', 'hot', 'room', 'temperature', 'finely',
  'roughly', 'optional', 'organic', 'plain', 'packed', 'sifted', 'of', 'a', 'the', 'and', 'or',
])

const coreTokens = (name: string): string[] =>
  name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token && !DESCRIPTOR_WORDS.has(token))

const singular = (token: string): string => (token.length > 3 && token.endsWith('s') ? token.slice(0, -1) : token)

// A partly typed word still counts as the same word, so backspacing through a name does not drop the link.
const sameToken = (a: string, b: string): boolean => {
  const x = singular(a)
  const y = singular(b)

  return x === y || x.startsWith(y) || y.startsWith(x)
}

const containsAll = (haystack: string[], needles: string[]): boolean =>
  needles.every((needle) => haystack.some((token) => sameToken(token, needle)))

// Conservative mirror of the server's core-ingredient check: lower-case, strip punctuation and descriptor words,
// and treat one name containing the other as the same ingredient. When unsure it says "same" (the server decides).
export const isSameIngredientCore = (before: string, after: string): boolean => {
  const a = coreTokens(before)
  const b = coreTokens(after)
  if (a.length === 0 || b.length === 0) return true

  return containsAll(a, b) || containsAll(b, a)
}

// Applies the edit rules to a stated equivalent when one ingredient line changes:
//   amount change: keep; unit change within volume: rescale; unit change to another kind: drop;
//   name change to a different core ingredient: drop.
export const updateStatedEquivalent = (
  prev: StatedEquivalent | null,
  before: StructuredIngredient,
  after: StructuredIngredient,
): StatedEquivalent | null => {
  if (!prev) return null
  if (!isSameIngredientCore(before.name, after.name)) return null
  if (before.unit === after.unit) return prev
  if (!after.unit || !isVolumeUnit(after.unit)) return null

  return rescaleStatedEquivalent(prev, after.unit)
}

export interface StatedEquivalentAmount {
  qty: number
  unit: string
  // The metric amount for `qty` of `unit`, unrounded.
  value: number
  metricUnit: StatedEquivalent['unit']
}

// The metric amount the equivalent gives for this ingredient line; null when the line has no usable amount or its
// unit cannot be reached from the equivalent's unit.
export const getStatedEquivalentAmount = (
  equivalent: StatedEquivalent,
  ingredient: StructuredIngredient,
): StatedEquivalentAmount | null => {
  const qty = parseQuantityNumber(ingredient.qty)
  if (qty === null || !ingredient.unit) return null

  const perUnit = ingredient.unit === equivalent.per_unit ? equivalent : rescaleStatedEquivalent(equivalent, ingredient.unit)
  if (!perUnit) return null

  return { qty, unit: ingredient.unit, value: qty * perUnit.amount, metricUnit: equivalent.unit }
}

export interface StatedEquivalentPreview {
  line: string
  conversion: IngredientConversion
}

// The metric preview for a line with a stated equivalent, computed without a request. Null when it cannot apply.
export const previewWithStatedEquivalent = (
  equivalent: StatedEquivalent,
  ingredient: StructuredIngredient,
): StatedEquivalentPreview | null => {
  const amount = getStatedEquivalentAmount(equivalent, ingredient)
  if (!amount) return null

  const converted = Math.max(1, roundCoarseAmount(amount.value))

  return {
    line: [converted, amount.metricUnit, ingredient.name].filter(Boolean).join(' '),
    conversion: {
      original_qty: amount.qty,
      original_unit: amount.unit,
      converted_qty: converted,
      converted_unit: amount.metricUnit,
      kind: amount.metricUnit === 'g' ? 'density' : 'volume',
      cup_ml: null,
      source: 'recipe',
    },
  }
}

interface FormatStatedEquivalentLineParams {
  label: string
  ingredient: StructuredIngredient
  equivalent: StatedEquivalent
  translateUnit: (unit: string, qty: string) => string
  /** Language used for the decimal separator; '.' when omitted. */
  locale?: string
}

// "From recipe: ½ cup = 60 ml". Uses the edited amount; with no usable amount it shows the stored ratio per one unit.
export const formatStatedEquivalentLine = ({
  label,
  ingredient,
  equivalent,
  translateUnit,
  locale,
}: FormatStatedEquivalentLineParams): string => {
  const amount = getStatedEquivalentAmount(equivalent, ingredient)
  const qty = amount?.qty ?? 1
  const unit = amount?.unit ?? equivalent.per_unit
  const value = amount?.value ?? equivalent.amount
  const qtyText = formatQuantity(qty, decimalSeparatorFor(locale))
  const metricText = `${Math.max(1, roundCoarseAmount(value))} ${translateUnit(equivalent.unit, '')}`

  return `${label}: ${qtyText} ${translateUnit(unit, qtyText)} = ${metricText}`
}
