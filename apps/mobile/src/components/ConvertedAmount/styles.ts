import { StyleSheet } from 'react-native'
import { palette, radius, space, typography } from '../../theme'

const BOX_MIN_HEIGHT = 26
const BOX_MARK_HEIGHT = 20
const SHEET_GAP = 14

export const styles = StyleSheet.create({
  box: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: BOX_MIN_HEIGHT,
    paddingVertical: 2,
    paddingHorizontal: 7,
    marginLeft: -7,
    marginVertical: -3,
    borderRadius: radius.chipThumb,
    borderWidth: 1,
    borderColor: palette.actionTrack,
    backgroundColor: palette.control,
  },
  boxText: { ...typography.cardTitle, ...typography.tabularNums, flexShrink: 1, color: palette.ink },
  approx: { ...typography.cardTitle, fontWeight: '700', color: palette.approxMark },
  mark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: BOX_MARK_HEIGHT,
    paddingHorizontal: 6,
    borderRadius: radius.badge,
    borderWidth: 1,
    borderColor: palette.actionTrack,
    backgroundColor: palette.control,
  },
  markText: { ...typography.badge, fontWeight: '700', color: palette.ink },
  markApprox: { ...typography.badge, fontWeight: '700', color: palette.approxMark },
  legendItem: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendLabel: { ...typography.tileMeta, flexShrink: 1, color: palette.textSecondary },
  sheetContent: { paddingHorizontal: 20, paddingTop: space.sm, gap: SHEET_GAP },
  card: { padding: SHEET_GAP, borderRadius: radius.card, backgroundColor: palette.card, gap: 10 },
  cardBlock: { gap: 2 },
  convertedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: palette.dividerCard },
})
