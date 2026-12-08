import { StyleSheet } from 'react-native'
import { palette, radius, screenGutter, sectionGap, space, typography } from '../../theme'

const TONIGHT_HEIGHT = 150
const TONIGHT_HERO_HEIGHT = 130

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: space.xl,
    backgroundColor: palette.background,
  },
  errorText: { ...typography.body, color: palette.error, textAlign: 'center' },
  content: { paddingBottom: space.xxl + sectionGap },
  flexFill: { flex: 1, minWidth: 0 },

  tonightSection: { paddingTop: space.sm, paddingHorizontal: screenGutter },
  tonightSurface: { padding: 0 },
  tonightHero: { height: TONIGHT_HEIGHT, justifyContent: 'flex-end', padding: space.lg },
  tonightHeroCompact: { height: TONIGHT_HERO_HEIGHT },
  tonightRows: { paddingHorizontal: space.lg, paddingTop: 2, paddingBottom: space.xs },
  tonightRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
  tonightContent: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  tonightText: { flex: 1, minWidth: 0, gap: 2 },
  tonightEmptyCard: { gap: space.lg },
  tonightEmptyHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tonightEmptyActions: { flexDirection: 'row', gap: space.sm },
  skeletonThumb: { width: 52, height: 52, borderRadius: radius.control, overflow: 'hidden' },
  skeletonKicker: { width: 72, height: 12, borderRadius: radius.badge, overflow: 'hidden', marginBottom: space.xs },
  skeletonTitle: { width: '60%', height: 17, borderRadius: radius.badge, overflow: 'hidden' },
  skeletonButton: { flex: 1, height: 44, borderRadius: radius.round, overflow: 'hidden' },
  tonightErrorRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },

  listSection: { paddingTop: space.md, paddingHorizontal: screenGutter },
  listCard: { padding: 0, paddingHorizontal: space.lg },
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  listBody: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.dividerCard },
  importRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  importRowText: { flex: 1, minWidth: 0, gap: space.xs },
  importProgress: { paddingTop: space.xs },

  timerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  timerRowMain: { flex: 1, minWidth: 0, gap: space.xs },
  timerRowHeader: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },

  jumpSection: { paddingHorizontal: screenGutter },
  jumpCard: { padding: 0 },
  jumpDivider: { marginHorizontal: space.md },
  jumpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    backgroundColor: palette.card,
  },
  jumpRowText: { flex: 1, minWidth: 0, gap: space.xs },

  shelfContent: { paddingHorizontal: screenGutter },
  shelfSeparator: { width: space.md },

  emptySection: { paddingTop: sectionGap, paddingHorizontal: screenGutter },
  emptyCard: { alignItems: 'center', gap: space.lg, padding: space.xl },
  emptyText: { alignItems: 'center', gap: space.xs },
  emptyCentered: { textAlign: 'center' },
})
