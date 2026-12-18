import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEY = 'recent-activity:v1'

export type CookSession = {
  recipeId: string
  stepIndex: number
  totalSteps: number
  updatedAt: number
}

export type LastViewed = {
  recipeId: string
  viewedAt: number
}

export type RecentActivity = {
  cook?: CookSession
  lastViewed?: LastViewed
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const parseCook = (value: unknown): CookSession | undefined => {
  if (!isRecord(value)) return undefined
  const { recipeId, stepIndex, totalSteps, updatedAt } = value
  if (
    typeof recipeId !== 'string' ||
    typeof stepIndex !== 'number' ||
    typeof totalSteps !== 'number' ||
    typeof updatedAt !== 'number'
  ) {
    return undefined
  }

  return { recipeId, stepIndex, totalSteps, updatedAt }
}

const parseLastViewed = (value: unknown): LastViewed | undefined => {
  if (!isRecord(value)) return undefined
  const { recipeId, viewedAt } = value
  if (typeof recipeId !== 'string' || typeof viewedAt !== 'number') return undefined

  return { recipeId, viewedAt }
}

const parseActivity = (raw: string | null): RecentActivity => {
  if (!raw) return {}

  const parsed: unknown = JSON.parse(raw)
  if (!isRecord(parsed)) return {}

  const activity: RecentActivity = {}
  const cook = parseCook(parsed.cook)
  const lastViewed = parseLastViewed(parsed.lastViewed)
  if (cook) activity.cook = cook
  if (lastViewed) activity.lastViewed = lastViewed

  return activity
}

export const readRecentActivity = async (): Promise<RecentActivity> => {
  try {
    return parseActivity(await AsyncStorage.getItem(STORAGE_KEY))
  } catch {
    return {}
  }
}

const persist = async (activity: RecentActivity): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(activity))
  } catch {}
}

export type DismissKind = 'cook' | 'viewed'

// Dismissing a cook row also hides the same recipe's last-viewed row so it does not pop up in its place.
export const withoutDismissed = (
  activity: RecentActivity,
  kind: DismissKind,
  recipeId: string,
): RecentActivity => {
  const clearCook = kind === 'cook' && activity.cook?.recipeId === recipeId
  const clearViewed = activity.lastViewed?.recipeId === recipeId
  if (!clearCook && !clearViewed) return activity

  const next = { ...activity }
  if (clearCook) delete next.cook
  if (clearViewed) delete next.lastViewed

  return next
}

// Serialises read-modify-write cycles so concurrent writers cannot overwrite each other.
let queue: Promise<unknown> = Promise.resolve()

const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const result = queue.then(task, task)
  queue = result.catch(() => {})

  return result
}

export const writeCookSession = (session: CookSession): Promise<RecentActivity> =>
  enqueue(async () => {
    const activity = { ...(await readRecentActivity()), cook: session }
    await persist(activity)

    return activity
  })

export const clearCookSession = (recipeId: string): Promise<RecentActivity> =>
  enqueue(async () => {
    const current = await readRecentActivity()
    if (current.cook?.recipeId !== recipeId) return current

    const { cook: _cook, ...activity } = current
    await persist(activity)

    return activity
  })

export const writeLastViewed = (recipeId: string): Promise<RecentActivity> =>
  enqueue(async () => {
    const activity = {
      ...(await readRecentActivity()),
      lastViewed: { recipeId, viewedAt: Date.now() },
    }
    await persist(activity)

    return activity
  })

/** Viewing and cooking history belongs to the account that made it. */
export const clearRecentActivity = (): Promise<void> => enqueue(() => persist({}))

export const dismissRecentActivity = (kind: DismissKind, recipeId: string): Promise<RecentActivity> =>
  enqueue(async () => {
    const current = await readRecentActivity()
    const next = withoutDismissed(current, kind, recipeId)
    if (next !== current) await persist(next)

    return next
  })
