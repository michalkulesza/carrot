import type { ImportJob, MealPlanEntry, RecipeOut } from '@carrot/shared/types'
import { addDays, startOfWeek, weekDays } from '../MealPlanPage/weekUtils'

export const MAX_IDEAS = 4
export const MAX_IMPORT_CARDS = 3

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening'
export type TonightKind = 'tonight' | 'tomorrow' | 'later'
export type ImportSourceKind =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'web'
  | 'text'
  | 'image'

type EntriesByDate = ReadonlyMap<string, readonly unknown[]>

/** Morning 5-11, afternoon 12-17, evening otherwise. */
export const greetingPeriod = (hour: number): GreetingPeriod => {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'afternoon'

  return 'evening'
}

/** First word of the nickname, or null when there is no usable name. */
export const greetingName = (nickname: string | null | undefined) =>
  nickname?.trim().split(/\s+/)[0] || null

/** The week (from the user's first weekday) that contains today. */
export const homeWeek = (todayIso: string, weekStartDay: number) => {
  const start = startOfWeek(todayIso, weekStartDay)

  return { start, dates: weekDays(start) }
}

/** Short "Thu 10" label for a YYYY-MM-DD date. */
export const formatDayShort = (iso: string, locale: string): string => {
  const [year = NaN, month = NaN, day = NaN] = iso.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
    date
  )

  return `${weekday} ${day}`
}

export interface TonightPick {
  entry: MealPlanEntry
  moreCount: number
}

/** The day's first recipe dish (else its first entry), plus how many other dishes it has. */
export const pickTonight = (
  entries: readonly MealPlanEntry[]
): TonightPick | null => {
  const entry = entries.find((item) => item.recipe) ?? entries[0]

  return entry ? { entry, moreCount: entries.length - 1 } : null
}

export const tonightKind = (date: string, todayIso: string): TonightKind => {
  if (date === todayIso) return 'tonight'

  return date === addDays(todayIso, 1) ? 'tomorrow' : 'later'
}

/** First day from today to the end of the week with nothing planned. */
export const firstFreeDay = (
  dates: readonly string[],
  entriesByDate: EntriesByDate,
  todayIso: string
): string | null =>
  dates.find(
    (date) => date >= todayIso && (entriesByDate.get(date)?.length ?? 0) === 0
  ) ?? null

/** The first recipe dish from today to the end of the week that is not marked as shopped. */
export const pickShoppingHint = (
  dates: readonly string[],
  entriesByDate: ReadonlyMap<string, readonly MealPlanEntry[]>,
  todayIso: string
): MealPlanEntry | null => {
  for (const date of dates) {
    if (date < todayIso) continue

    const found = entriesByDate
      .get(date)
      ?.find((entry) => entry.recipe && !entry.shopped_at)
    if (found) return found
  }

  return null
}

/** True when the rest of the week has recipe dishes and every one is marked as shopped. */
export const isWeekShopped = (
  dates: readonly string[],
  entriesByDate: ReadonlyMap<string, readonly MealPlanEntry[]>,
  todayIso: string
): boolean =>
  dates.some(
    (date) =>
      date >= todayIso && entriesByDate.get(date)?.some((entry) => entry.recipe)
  ) && pickShoppingHint(dates, entriesByDate, todayIso) === null

/** FNV-1a: a small stable string hash used to shuffle ties the same way all day. */
export const seededHash = (text: string): number => {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }

  return hash
}

interface RankIdeasOptions {
  plannedIds: ReadonlySet<string>
  counts: Readonly<Record<string, number>>
  /** Date ISO, so the order is stable for a day and changes the next. */
  seed: string
  limit?: number
}

/** Library recipes not planned this week: favourites first, then fewest cooks, ties shuffled by seed. */
export const rankIdeas = (
  recipes: readonly RecipeOut[],
  { plannedIds, counts, seed, limit = MAX_IDEAS }: RankIdeasOptions
): RecipeOut[] =>
  recipes
    .filter((recipe) => !plannedIds.has(recipe.id))
    .map((recipe) => ({
      recipe,
      favourite: recipe.is_favourite ? 0 : 1,
      cooks: counts[recipe.id] ?? 0,
      tie: seededHash(`${seed}|${recipe.id}`),
    }))
    .sort(
      (a, b) => a.favourite - b.favourite || a.cooks - b.cooks || a.tie - b.tie
    )
    .slice(0, limit)
    .map(({ recipe }) => recipe)

export type IdeaReason = 'favourite' | 'unseen' | 'other'

export const ideaReason = (recipe: RecipeOut, cooks: number): IdeaReason => {
  if (recipe.is_favourite) return 'favourite'

  return cooks === 0 ? 'unseen' : 'other'
}

const SOURCE_HOSTS: [string, ImportSourceKind][] = [
  ['instagram.com', 'instagram'],
  ['tiktok.com', 'tiktok'],
  ['youtube.com', 'youtube'],
  ['youtu.be', 'youtube'],
]

export const importSourceKind = (job: ImportJob): ImportSourceKind => {
  if (job.kind === 'text') return 'text'
  if (job.kind === 'image') return 'image'

  try {
    const host = new URL(job.source_url ?? '').hostname.replace(/^www\./, '')
    const match = SOURCE_HOSTS.find(
      ([domain]) => host === domain || host.endsWith(`.${domain}`)
    )

    return match ? match[1] : 'web'
  } catch {
    return 'web'
  }
}

/** Share of the import's steps done (0..1), or null when the server has not reported any. */
export const importProgress = (job: ImportJob): number | null => {
  const { progress_step_index: index, progress_step_count: count } = job
  if (index === null || count === null || count <= 0) return null

  return Math.min(1, Math.max(0, index / count))
}

/** The most recent jobs first, capped for the Home row. */
export const recentImports = (
  jobs: readonly ImportJob[],
  limit = MAX_IMPORT_CARDS
): ImportJob[] =>
  [...jobs]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)

const BADGE_LABELS: Partial<Record<ImportSourceKind, string>> = {
  instagram: 'IG',
  tiktok: 'TT',
  youtube: 'YT',
  text: 'Aa',
  image: 'IMG',
}

/** Two-letter badge text: IG / TT / YT, the site's initial for other links, or a type hint. */
export const importBadgeLabel = (job: ImportJob): string => {
  const kind = importSourceKind(job)
  const fixed = BADGE_LABELS[kind]
  if (fixed) return fixed

  try {
    const host = new URL(job.source_url ?? '').hostname.replace(/^www\./, '')

    return host.charAt(0).toUpperCase() || 'W'
  } catch {
    return 'W'
  }
}

/** The plan page for a week, optionally asking it to swap an entry (`?swap=`). */
export const planPath = (
  week: string,
  currentWeek: string,
  swapEntryId?: string
): string => {
  const params: string[] = []
  if (week !== currentWeek) params.push(`week=${week}`)
  if (swapEntryId) params.push(`swap=${encodeURIComponent(swapEntryId)}`)

  return params.length > 0 ? `/plan?${params.join('&')}` : '/plan'
}

/** Full weekday name ("Sunday") for a YYYY-MM-DD date. */
export const formatWeekdayLong = (iso: string, locale: string): string => {
  const [year = NaN, month = NaN, day = NaN] = iso.split('-').map(Number)

  return new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(
    new Date(year, month - 1, day)
  )
}
