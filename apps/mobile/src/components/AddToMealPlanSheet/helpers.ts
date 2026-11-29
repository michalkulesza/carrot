import type { TFunction } from 'i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { parseISODateLocal, toISODate } from '@carrot/shared/utils/dateUtils'
import { formatWeekdayDayMonth, getDateFormatter, getEntryTitle } from '../../features/mealPlan/weeks'

const shiftDay = (iso: string, days: number): string => {
  const date = parseISODateLocal(iso)

  return toISODate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days))
}

const getRelativeDayLabel = (iso: string, todayIso: string, t: TFunction): string | null => {
  if (iso === todayIso) return t('mealPlan.today')
  if (iso === shiftDay(todayIso, 1)) return t('nextMeal.tomorrow')
  if (iso === shiftDay(todayIso, -1)) return t('home.yesterday')

  return null
}

const formatLongDate = (iso: string, locale: string): string =>
  getDateFormatter(locale, { weekday: 'long', day: 'numeric', month: 'short' }).format(parseISODateLocal(iso))

export const getDayTitle = (iso: string, todayIso: string, locale: string, t: TFunction): string =>
  getRelativeDayLabel(iso, todayIso, t) ?? formatLongDate(iso, locale)

export const getDayActionLabel = (
  kind: 'add' | 'added',
  iso: string,
  todayIso: string,
  locale: string,
  t: TFunction,
): string => {
  if (iso === todayIso) return t(kind === 'add' ? 'mealPlan.addToToday' : 'mealPlan.addedToToday')
  if (iso === shiftDay(todayIso, 1)) return t(kind === 'add' ? 'mealPlan.addToTomorrow' : 'mealPlan.addedToTomorrow')

  const day = formatWeekdayDayMonth(iso, locale)

  return t(kind === 'add' ? 'mealPlan.addToDay' : 'mealPlan.addedToDay', { day })
}

export const isRecipePlanned = (entries: MealPlanEntry[] | undefined, recipeId: string): boolean =>
  Boolean(entries?.some((entry) => entry.recipe?.id === recipeId))

export const sortCurrentRecipeFirst = (entries: MealPlanEntry[], recipeId: string): MealPlanEntry[] =>
  [...entries].sort((a, b) => Number(b.recipe?.id === recipeId) - Number(a.recipe?.id === recipeId))

export const getDishLineKey = (entry: MealPlanEntry): string => (entry.recipe ? `recipe-${entry.recipe.id}` : entry.id)

export const buildAccessibilityLabel = (
  iso: string,
  todayIso: string,
  locale: string,
  entries: MealPlanEntry[],
  t: TFunction,
): string => {
  const relative = getRelativeDayLabel(iso, todayIso, t)
  const date = formatLongDate(iso, locale)
  const dishes = entries.length === 0 ? t('mealPlan.free') : entries.map(getEntryTitle).join(', ')

  return [date, relative, dishes].filter(Boolean).join(', ')
}
