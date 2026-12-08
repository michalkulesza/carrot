import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import {
  clearFilterGroup,
  facetCounts,
  groupLabel,
  matchesFilters,
  selectedSlugsFor,
  toggleFilterValue,
  type BrowseFilterState,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import TaxonomyOptions from '../../components/taxonomy/TaxonomyOptions'
import { AppText } from '../../components/ui'
import { PersistentSheet } from '../../components/ui/sheet'
import { usePresentableSheet, type HideOptions } from '../../components/ui/usePresentableSheet'
import { screenGutter, space } from '../../theme'
import GroupSheetFooter from './GroupSheetFooter'

export interface GroupSheetControls {
  present: () => void
  hide: (options?: HideOptions) => void
}

type SheetPhase = 'hidden' | 'sliding' | 'open'

// Staggered so the hidden sheets don't all mount in the same frame.
const WARM_STAGGER_MS = 120

interface GroupSheetProps {
  group: TaxonomyGroup
  filters: BrowseFilterState
  counts: Record<string, number>
  resultCount: number
  library: RecipeOut[]
  warm: boolean
  warmOrder: number
  onRegister: (group: TaxonomyGroup, controls: GroupSheetControls | null) => void
  onClosed: (group: TaxonomyGroup) => void
  onToggle: (group: TaxonomyGroup, slug: string) => void
  onClear: (group: TaxonomyGroup) => void
}

const countMatches = (library: RecipeOut[], filters: BrowseFilterState) =>
  library.reduce((sum, recipe) => sum + (matchesFilters(recipe, filters) ? 1 : 0), 0)

// One sheet per group, so opening never swaps content: a resize mid-slide made gorhom cancel the open.
const GroupSheet = ({
  group,
  filters: liveFilters,
  counts: liveCounts,
  resultCount: liveResultCount,
  library,
  warm,
  warmOrder,
  onRegister,
  onClosed,
  onToggle,
  onClear,
}: GroupSheetProps) => {
  const { t } = useTranslation()
  const [phase, setPhase] = useState<SheetPhase>('hidden')
  const [draft, setDraft] = useState<BrowseFilterState | null>(null)
  const draftRef = useRef<BrowseFilterState | null>(null)
  const liveFiltersRef = useRef(liveFilters)
  liveFiltersRef.current = liveFilters

  // Changes stay in a local draft while the sheet is open and reach the screen behind (pills, list) only when it
  // closes: the list rebuilds in batches for seconds after a change, and that held up every tap in the sheet.
  const syncToScreen = useCallback(() => {
    const next = draftRef.current
    draftRef.current = null
    if (!next) return

    const wanted = selectedSlugsFor(next, group)
    const current = selectedSlugsFor(liveFiltersRef.current, group)
    if (wanted.length === 0 && current.length > 0) {
      onClear(group)
    } else {
      // Removals first: time is single-choice, so adding first would leave the old value behind.
      for (const slug of current) if (!wanted.includes(slug)) onToggle(group, slug)
      for (const slug of wanted) if (!current.includes(slug)) onToggle(group, slug)
    }
    setDraft(null)
  }, [onToggle, onClear, group])

  const updateDraft = useCallback((change: (current: BrowseFilterState) => BrowseFilterState) => {
    const next = change(draftRef.current ?? liveFiltersRef.current)
    draftRef.current = next
    setDraft(next)
  }, [])
  const syncToScreenRef = useRef(syncToScreen)
  syncToScreenRef.current = syncToScreen

  const handleOpened = useCallback(() => setPhase('open'), [])
  const handleClosed = useCallback(() => {
    syncToScreen()
    setPhase('hidden')
    onClosed(group)
  }, [syncToScreen, onClosed, group])
  const sheet = usePresentableSheet(handleClosed, handleOpened)
  const { present: presentSheet, hide: hideSheet, prewarm, release } = sheet

  // Hidden sheets follow the screen at low priority; while sliding up the content is frozen, because a resize
  // mid-slide makes gorhom cancel the open.
  const live = useMemo(
    () => ({ filters: liveFilters, counts: liveCounts, resultCount: liveResultCount }),
    [liveFilters, liveCounts, liveResultCount],
  )
  const deferred = useDeferredValue(live)
  const baseRef = useRef(deferred)
  if (phase === 'open') baseRef.current = live
  else if (phase === 'hidden') baseRef.current = deferred
  const base = baseRef.current

  // Only a sheet with unapplied changes counts for itself; otherwise it reuses the screen's counts.
  const draftCounts = useMemo(
    () => (draft ? { counts: facetCounts(library, draft)[group], resultCount: countMatches(library, draft) } : null),
    [draft, library, group],
  )
  const filters = draft ?? base.filters
  const { counts, resultCount } = draftCounts ?? base
  const selected = useMemo(() => selectedSlugsFor(filters, group), [filters, group])

  const handleToggle = useCallback(
    (toggledGroup: TaxonomyGroup, slug: string) => updateDraft((current) => toggleFilterValue(current, toggledGroup, slug)),
    [updateDraft],
  )

  const handleClear = useCallback(() => updateDraft((current) => clearFilterGroup(current, group)), [updateDraft, group])

  const present = useCallback(() => {
    setPhase((current) => (current === 'open' ? current : 'sliding'))
    presentSheet()
  }, [presentSheet])

  const hide = useCallback(
    (options?: HideOptions) => {
      setPhase((current) => (current === 'sliding' ? 'hidden' : current))
      hideSheet(options)
    },
    [hideSheet],
  )

  const title = group === 'method' ? t('taxonomy.methodSheetTitle') : groupLabel(t, group)
  const hint = t(`taxonomy.hint.${group}`, { defaultValue: '' })

  useEffect(() => {
    onRegister(group, { present, hide })

    return () => onRegister(group, null)
  }, [onRegister, group, present, hide])

  useEffect(() => {
    if (!warm) {
      release()
      return
    }

    const timer = setTimeout(prewarm, warmOrder * WARM_STAGGER_MS)

    return () => clearTimeout(timer)
  }, [warm, warmOrder, prewarm, release])

  useEffect(() => () => syncToScreenRef.current(), [])

  return (
    <PersistentSheet sheet={sheet}>
      <BottomSheetScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <AppText variant="sectionHeading" accessibilityRole="header">
            {title}
          </AppText>
          {hint ? (
            <AppText variant="meta" tone="textSecondary">
              {hint}
            </AppText>
          ) : null}
        </View>
        <TaxonomyOptions group={group} selected={selected} counts={counts} onToggle={handleToggle} />
        <GroupSheetFooter
          canClear={selected.length > 0}
          resultCount={resultCount}
          onClear={handleClear}
          onShow={sheet.close}
        />
      </BottomSheetScrollView>
    </PersistentSheet>
  )
}

const styles = StyleSheet.create({
  // The card floats above the home indicator, so it only needs the same breathing room as its sides, not the safe area.
  content: { paddingHorizontal: screenGutter, paddingTop: space.sm, paddingBottom: screenGutter },
  header: { gap: 3, marginBottom: 18 },
})

export default memo(GroupSheet)
