import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useRecipes } from '@carrot/shared/hooks/useRecipes'
import { useTodayIso } from '@carrot/shared/hooks/useTodayIso'
import type {
  MealPlanEntry,
  RecipeOut,
  UserPreferences,
} from '@carrot/shared/types'
import { useHousehold } from '../../context/useHousehold'
import {
  DESKTOP_QUERY,
  useMediaQuery,
} from '../../components/Auth/FeatureOrbit/useMediaQuery'
import { useAnnounce } from '../../hooks/useAnnounce'
import { useRouteNavigation } from '../../routing/useRouteNavigation'
import SkeletonRegion from '../../components/Skeleton/SkeletonRegion'
import MealPlanHeader from './MealPlanHeader'
import MealPlanPageSkeleton from './MealPlanPageSkeleton'
import PickerSheet from './PickerSheet'
import { FOCUS_RING } from '../../utils/focusRing'
import WeekList from './WeekList'
import { MealPlanSidePanel, type SidePanelMode } from './SidePanel'
import { exportMealPlan } from './helpers'
import { printMealPlan } from './printMealPlan'
import { entryTitle } from './dishEntry'
import { useDishActions } from './useDishActions'
import { useMealPlanActions } from './useMealPlanActions'
import { defaultWeekStartDay } from '@carrot/shared/utils/defaultWeekStart'
import { useWeekEntries } from './useWeekEntries'
import { readSwapId, resolveWeek, weekPath } from './weekRoute'
import {
  DAYS_PER_WEEK,
  VISIBLE_WEEKS,
  addDays,
  formatWeekRange,
  startOfWeek,
  weeksBetween,
} from './weekUtils'

interface MealPlanPageProps {
  recipes: RecipeOut[]
  preferences: UserPreferences | null
}

const groupByDate = (entries: MealPlanEntry[]) => {
  const byDate = new Map<string, MealPlanEntry[]>()
  for (const entry of entries) {
    const day = byDate.get(entry.date)
    if (day) day.push(entry)
    else byDate.set(entry.date, [entry])
  }

  return byDate
}

/** Reuses `previous`'s array for every day whose entries are identical. */
const shareUnchangedDays = (
  previous: Map<string, MealPlanEntry[]>,
  next: Map<string, MealPlanEntry[]>
) => {
  for (const [date, day] of next) {
    const before = previous.get(date)
    if (
      before &&
      before.length === day.length &&
      before.every((entry, i) => entry === day[i])
    )
      next.set(date, before)
  }

  return next
}

const INSIGHTS: SidePanelMode = { kind: 'insights' }

/** A request to bring a day into view; a new `id` re-triggers it even for the same date. */
interface DayFocus {
  date: string
  id: number
}

const MealPlanPage = ({ recipes, preferences }: MealPlanPageProps) => {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const location = useLocation()
  const navigate = useNavigate()
  const { openRecipe } = useRouteNavigation()
  const { activeHousehold } = useHousehold()
  // Same cached query AppShell reads: the page only gets the list, so its first load is read here.
  const { isLoading: recipesLoading } = useRecipes()
  // Until the first weekday is known the week is a guess: show the placeholder instead of flipping.
  // A failed load is not "loading", so it continues with the locale default.
  const { isLoading: preferencesLoading } = usePreferences()
  const isLarge = useMediaQuery(DESKTOP_QUERY)

  const weekStartDay =
    preferences?.week_start_day ?? defaultWeekStartDay(locale)
  const todayIso = useTodayIso()
  const currentWeek = startOfWeek(todayIso, weekStartDay)
  const { week: start, canonical } = resolveWeek(
    location.search,
    currentWeek,
    weekStartDay
  )

  useEffect(() => {
    if (canonical && !preferencesLoading) navigate(canonical, { replace: true })
  }, [canonical, preferencesLoading, navigate])

  // Changing week swaps the list in place, so say which week is showing (not on first load).
  const announce = useAnnounce()
  const shownWeek = useRef<string | null>(null)
  useEffect(() => {
    if (preferencesLoading || shownWeek.current === start) return

    const isFirstWeek = shownWeek.current === null
    shownWeek.current = start
    if (isFirstWeek) return

    announce(
      t('a11y.planning.weekShown', { range: formatWeekRange(start, locale) })
    )
  }, [start, locale, preferencesLoading, announce, t])

  const { entries, isLoading, loadFailed, retry } = useWeekEntries(start)
  const { addDish, moveDish, removeDish, removeWithUndo } = useMealPlanActions()
  const [mode, setMode] = useState<SidePanelMode>(INSIGHTS)
  const [focus, setFocus] = useState<DayFocus | null>(null)

  // Days whose entries are unchanged keep their array identity so memoized rows skip rendering.
  const [entriesSource, setEntriesSource] = useState(entries)
  const [entriesByDate, setEntriesByDate] = useState(() => groupByDate(entries))
  if (entriesSource !== entries) {
    setEntriesSource(entries)
    setEntriesByDate((previous) =>
      shareUnchangedDays(previous, groupByDate(entries))
    )
  }

  const weekRecipes = useMemo(() => {
    const end = addDays(start, DAYS_PER_WEEK)
    const byId = new Map<string, RecipeOut>()
    for (const entry of entries) {
      if (entry.recipe && entry.date < end)
        byId.set(entry.recipe.id, entry.recipe)
    }

    return [...byId.values()]
  }, [entries, start])

  const selectedDate = mode.kind === 'picker' ? mode.date : null
  const addedRecipeIds = useMemo(
    () =>
      new Set(
        (selectedDate ? (entriesByDate.get(selectedDate) ?? []) : []).flatMap(
          (entry) => (entry.recipe ? [entry.recipe.id] : [])
        )
      ),
    [entriesByDate, selectedDate]
  )

  const openPicker = useCallback(
    (date: string) => setMode({ kind: 'picker', date }),
    []
  )
  const closePanel = useCallback(() => setMode(INSIGHTS), [])

  // Home's "Swap dish" lands here with `?swap=<entryId>`: open the picker in replace mode once the
  // entry is loaded, then drop the param. Unknown ids are ignored (and dropped) after the week loads.
  const swapId = readSwapId(location.search)
  const [handledSwapId, setHandledSwapId] = useState<string | null>(null)
  if (!swapId && handledSwapId) setHandledSwapId(null)
  const swapReady = !canonical && !isLoading && !preferencesLoading
  if (swapId && swapReady && handledSwapId !== swapId) {
    setHandledSwapId(swapId)
    const entry = entries.find((candidate) => candidate.id === swapId)
    if (entry)
      setMode({ kind: 'picker', date: entry.date, replaceEntryId: entry.id })
  }
  useEffect(() => {
    if (!swapId || !swapReady) return

    navigate(weekPath(start, currentWeek), { replace: true })
  }, [swapId, swapReady, entries, start, currentWeek, navigate])

  const dishActions = useDishActions({
    openRecipe,
    moveDish,
    removeWithUndo,
    openPicker: setMode,
    weekStartDay,
  })

  // Drop handlers read the latest data through a ref so DayRow's props stay stable.
  const dropDataRef = useRef({ entries, entriesByDate, recipes })
  useEffect(() => {
    dropDataRef.current = { entries, entriesByDate, recipes }
  })

  const handleDropEntry = useCallback(
    (entryId: string, date: string) => {
      const dropped = dropDataRef.current.entries.find(
        (entry) => entry.id === entryId
      )
      void moveDish(entryId, date, dropped ? entryTitle(dropped) : undefined)
    },
    [moveDish]
  )

  const handleAddRecipe = useCallback(
    (recipe: RecipeOut) => {
      if (mode.kind !== 'picker') return

      const replaced = mode.replaceEntryId
        ? entries.find((entry) => entry.id === mode.replaceEntryId)
        : undefined
      if (!replaced && addedRecipeIds.has(recipe.id)) return

      const item = { recipeId: recipe.id, recipe }
      if (!replaced) {
        void addDish(mode.date, item)

        return
      }

      // Swap: add the new dish, then drop the old one; closing the panel blocks a second click.
      closePanel()
      if (replaced.recipe?.id === recipe.id) return
      void addDish(mode.date, item).then((added) => {
        if (added) void removeDish(replaced.id)
      })
    },
    [mode, entries, addedRecipeIds, addDish, removeDish, closePanel]
  )

  const handleAddText = useCallback(
    (text: string) => {
      if (mode.kind !== 'picker') return

      const replaced = mode.replaceEntryId
        ? entries.find((entry) => entry.id === mode.replaceEntryId)
        : undefined
      if (replaced) closePanel()
      void addDish(mode.date, { text }).then((added) => {
        if (added && replaced) void removeDish(replaced.id)
      })
    },
    [mode, entries, addDish, removeDish, closePanel]
  )

  const handleDropRecipe = useCallback(
    (recipeId: string, date: string) => {
      const data = dropDataRef.current
      const recipe = data.recipes.find((candidate) => candidate.id === recipeId)
      const onDay = data.entriesByDate.get(date) ?? []
      if (!recipe || onDay.some((entry) => entry.recipe?.id === recipeId))
        return

      void addDish(date, { recipeId, recipe })
    },
    [addDish]
  )

  const goToWeek = useCallback(
    (week: string) => navigate(weekPath(week, currentWeek)),
    [currentWeek, navigate]
  )
  const handlePrev = useCallback(
    () => goToWeek(addDays(start, -DAYS_PER_WEEK)),
    [goToWeek, start]
  )
  const handleNext = useCallback(
    () => goToWeek(addDays(start, DAYS_PER_WEEK)),
    [goToWeek, start]
  )
  const handleToday = useCallback(
    () => goToWeek(currentWeek),
    [goToWeek, currentWeek]
  )
  const handleSelectDay = useCallback(
    (date: string) => {
      const lastVisible = addDays(start, DAYS_PER_WEEK * VISIBLE_WEEKS - 1)
      if (date < start || date > lastVisible)
        goToWeek(startOfWeek(date, weekStartDay))
      setFocus((previous) => ({ date, id: (previous?.id ?? 0) + 1 }))
    },
    [start, weekStartDay, goToWeek]
  )
  const handlePrint = useCallback(
    () => printMealPlan(entries, start),
    [entries, start]
  )
  const handleExport = useCallback(
    () =>
      void exportMealPlan(
        start,
        addDays(start, DAYS_PER_WEEK * VISIBLE_WEEKS - 1),
        locale,
        weekStartDay
      ),
    [start, locale, weekStartDay]
  )

  const panel = (
    <MealPlanSidePanel
      mode={mode}
      recipes={recipes}
      recipesLoading={recipesLoading}
      householdName={activeHousehold?.name ?? t('households.personal')}
      addedRecipeIds={addedRecipeIds}
      onAddRecipe={handleAddRecipe}
      onAddText={handleAddText}
      onClose={closePanel}
      onSelectDay={handleSelectDay}
    />
  )

  if (preferencesLoading)
    return (
      <SkeletonRegion className="flex min-h-full flex-col">
        <MealPlanPageSkeleton />
      </SkeletonRegion>
    )

  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pb-24 pt-4 md:px-6 lg:h-[calc(100dvh-1rem)] lg:min-h-0 lg:pb-0">
      <MealPlanHeader
        start={start}
        offset={weeksBetween(currentWeek, start)}
        locale={locale}
        weekRecipes={weekRecipes}
        exportDisabled={isLoading || loadFailed || entries.length === 0}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        onPrint={handlePrint}
        onExport={handleExport}
      />
      <div className="flex min-h-0 flex-1 gap-4">
        {loadFailed ? (
          <div
            role="alert"
            className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 rounded-t-card bg-surface-raised p-8 text-center"
          >
            <p className="text-sm text-ink-secondary">
              {t('mealPlan.loadFailed')}
            </p>
            <button
              type="button"
              onClick={retry}
              className={`cursor-pointer rounded-xl bg-action px-5 py-2.5 text-sm font-extrabold text-action-foreground transition-colors hover:bg-action-hover motion-reduce:transition-none ${FOCUS_RING}`}
            >
              {t('common.tryAgain')}
            </button>
          </div>
        ) : (
          <WeekList
            start={start}
            currentWeek={currentWeek}
            locale={locale}
            today={todayIso}
            loading={isLoading}
            selectedDate={selectedDate}
            focus={focus}
            entriesByDate={entriesByDate}
            actions={dishActions}
            onOpenPicker={openPicker}
            onDropEntry={handleDropEntry}
            onDropRecipe={handleDropRecipe}
          />
        )}
        {isLarge && (
          <aside
            aria-label={t('mealPlan.sidePanel')}
            className="flex w-100 shrink-0 flex-col overflow-hidden rounded-t-card bg-surface-raised"
          >
            {panel}
          </aside>
        )}
      </div>
      {!isLarge && mode.kind === 'picker' && (
        <PickerSheet onClose={closePanel}>{panel}</PickerSheet>
      )}
    </div>
  )
}

export default MealPlanPage
