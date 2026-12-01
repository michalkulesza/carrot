import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ExpandableText, SectionHeader } from '../../components/ui'
import { screenGutter } from '../../theme'

const SECTION_TOP_GAP = 36

const SourceNotesSection = ({ notes }: { notes: string }) => {
  const { t } = useTranslation()

  return (
    <View>
      <SectionHeader title={t('recipes.sourceNotes')} topGap={SECTION_TOP_GAP} />
      <View style={styles.body}>
        <ExpandableText text={notes} selectable />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: screenGutter },
})

export default memo(SourceNotesSection)
