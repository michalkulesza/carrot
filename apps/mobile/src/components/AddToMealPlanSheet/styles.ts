import { StyleSheet } from 'react-native'
import { palette, radius, space, typography } from '../../theme'

const ROW_BORDER_WIDTH = 1.5
const DATE_COLUMN_MIN_WIDTH = 44
const FREE_SLOT_SIZE = 28

export const HEADER_THUMB_SIZE = 44

export const styles = StyleSheet.create({
  body: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.xs,
    marginBottom: space.lg,
  },
  headerText: { flex: 1, minWidth: 0 },
  headerTitle: { ...typography.sheetTitle, color: palette.ink },
  headerRecipe: { ...typography.meta, color: palette.textSecondary },

  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: space.xl, paddingBottom: space.sm, gap: space.sm },

  weekHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: space.md,
    paddingHorizontal: space.xs,
    paddingBottom: space.xs,
  },
  weekHeaderFirst: { paddingTop: 0 },
  weekLabel: { ...typography.kicker, color: palette.textSecondary },
  weekLabelCurrent: { color: palette.actionText },
  weekRange: { ...typography.tileMeta, color: palette.textSecondary },

  dayRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    padding: space.md,
    borderWidth: ROW_BORDER_WIDTH,
    borderRadius: radius.option,
  },
  dayRowPast: { opacity: 0.5 },
  dateColumn: { minWidth: DATE_COLUMN_MIN_WIDTH, alignItems: 'center' },
  weekday: { ...typography.microBadge, letterSpacing: 0.44, textTransform: 'uppercase', color: palette.textTertiary },
  dayNumber: { ...typography.sheetTitle, ...typography.tabularNums, color: palette.ink },
  dateTextToday: { color: palette.action },
  dayContent: { flex: 1, minWidth: 0, gap: space.sm },
  dayTitle: { ...typography.tileTitle, color: palette.ink },

  dishLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dishTitle: { ...typography.pillMedium, color: palette.bodyOnCard, flex: 1 },
  dishTitleCurrent: { ...typography.tileLabel },
  addedBadge: { ...typography.microBadge, textTransform: 'uppercase', color: palette.success },

  freeSlot: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  freeBox: {
    width: FREE_SLOT_SIZE,
    height: FREE_SLOT_SIZE,
    borderRadius: radius.chipThumb,
    borderWidth: ROW_BORDER_WIDTH,
    borderStyle: 'dashed',
  },
  freeLabel: { ...typography.pillMedium, color: palette.textTertiary },
  freeLabelSelected: { color: palette.actionText },

  footer: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg },
  notice: { marginBottom: space.md },
  noticeSuccess: { ...typography.chip, color: palette.success },
  noticeError: { ...typography.chip, color: palette.error },
})
