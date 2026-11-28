import { StyleSheet } from 'react-native'
import { screenGutter, space } from '../../theme'

const SECTION_GAP = 18

export const sheetStyles = StyleSheet.create({
  body: { paddingHorizontal: screenGutter, paddingTop: space.sm, gap: SECTION_GAP },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  footer: { paddingHorizontal: screenGutter, paddingTop: space.sm },
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: screenGutter, paddingTop: space.sm, gap: SECTION_GAP, paddingBottom: space.lg },
})
