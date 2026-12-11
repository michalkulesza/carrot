/**
 * PLACEHOLDER DATA — the "Your cooking" insights panel has no backend yet.
 * Replace this module with the real stats API response (same shape) once it exists.
 */

export const INSIGHT_PERIODS = ['7d', '30d', '3m', '6m', '12m'] as const
export type InsightPeriod = (typeof INSIGHT_PERIODS)[number]
export const DEFAULT_INSIGHT_PERIOD: InsightPeriod = '30d'

export const PROTEIN_KEYS = [
  'chicken',
  'beef',
  'veggie',
  'pork',
  'fish',
  'eggs',
] as const
export type ProteinKey = (typeof PROTEIN_KEYS)[number]

export const BASE_KEYS = [
  'pasta',
  'rice',
  'potato',
  'bread',
  'noodles',
] as const
export type BaseKey = (typeof BASE_KEYS)[number]

/** r = recipe, q = quick meal, n = nothing planned. */
export type StripCell = 'r' | 'q' | 'n'

export interface PeriodInsights {
  daysPlanned: number
  daysTotal: number
  differentDishes: number
  takeaways: number
  /** Day-by-day strip; only provided for short periods. */
  strip?: readonly StripCell[]
  protein: Record<ProteinKey, number>
  base: Record<BaseKey, number>
  /** Inline i18n key shown under a protein bar. */
  proteinNotes?: Partial<Record<ProteinKey, string>>
  tipKey: string
  tipValues?: Record<string, string | number>
}

const stripOf = (cells: string): StripCell[] => cells.split('') as StripCell[]

const protein = (
  values: readonly [number, number, number, number, number, number]
): Record<ProteinKey, number> => ({
  chicken: values[0],
  beef: values[1],
  veggie: values[2],
  pork: values[3],
  fish: values[4],
  eggs: values[5],
})

const base = (
  values: readonly [number, number, number, number, number]
): Record<BaseKey, number> => ({
  pasta: values[0],
  rice: values[1],
  potato: values[2],
  bread: values[3],
  noodles: values[4],
})

const THREE_MONTHS_PROTEIN = [27, 18, 15, 9, 3, 6] as const
const THREE_MONTHS_BASE = [30, 18, 12, 9, 6] as const

export const PLACEHOLDER_INSIGHTS: Record<InsightPeriod, PeriodInsights> = {
  '7d': {
    daysPlanned: 6,
    daysTotal: 7,
    differentDishes: 6,
    takeaways: 1,
    strip: stripOf('rrqrrrn'),
    protein: protein([2, 1, 1, 1, 1, 1]),
    base: base([2, 1, 1, 1, 1]),
    tipKey: 'mealPlan.panel.tip.7d',
  },
  '30d': {
    daysPlanned: 26,
    daysTotal: 30,
    differentDishes: 21,
    takeaways: 4,
    strip: stripOf('rrqrrnrrqrrrrnrqrrrqrrnrrqrrnr'),
    protein: protein([9, 6, 5, 3, 1, 2]),
    base: base([10, 6, 4, 3, 2]),
    proteinNotes: { fish: 'mealPlan.panel.fishOnceNote' },
    tipKey: 'mealPlan.panel.tip.30d',
    tipValues: { pasta: 10, potato: 4, recipe: 'Baked salmon' },
  },
  '3m': {
    daysPlanned: 81,
    daysTotal: 91,
    differentDishes: 38,
    takeaways: 11,
    protein: protein(THREE_MONTHS_PROTEIN),
    base: base(THREE_MONTHS_BASE),
    tipKey: 'mealPlan.panel.tip.3m',
    tipValues: { count: 3 },
  },
  '6m': {
    daysPlanned: 158,
    daysTotal: 182,
    differentDishes: 52,
    takeaways: 23,
    protein: protein(
      THREE_MONTHS_PROTEIN.map((n) => n * 2) as [
        number,
        number,
        number,
        number,
        number,
        number,
      ]
    ),
    base: base(
      THREE_MONTHS_BASE.map((n) => n * 2) as [
        number,
        number,
        number,
        number,
        number,
      ]
    ),
    tipKey: 'mealPlan.panel.tip.6m',
  },
  '12m': {
    daysPlanned: 311,
    daysTotal: 365,
    differentDishes: 74,
    takeaways: 41,
    protein: protein([108, 72, 60, 36, 12, 24]),
    base: base([120, 72, 48, 36, 24]),
    tipKey: 'mealPlan.panel.tip.12m',
    tipValues: { dishes: 74, recipe: 'Lemon pasta', count: 19 },
  },
}
