import { memo, useMemo } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { taxonomyEntries, taxonomyLabel, type RecipeTaxonomy } from '@carrot/shared/taxonomy'
import TaxonomyEditorSheet from '../../components/taxonomy/TaxonomyEditorSheet'
import { Pill, usePresentableSheet } from '../../components/ui'
import { styles } from './styles'

interface TaxonomySectionProps {
  taxonomy: RecipeTaxonomy
  onChange?: (taxonomy: RecipeTaxonomy) => void
}

const TaxonomySection = ({ taxonomy, onChange }: TaxonomySectionProps) => {
  const { t } = useTranslation()
  const editorSheet = usePresentableSheet()

  const entries = useMemo(() => taxonomyEntries(taxonomy), [taxonomy])

  return (
    <>
      <View style={styles.tagRow}>
        {entries.map(({ group, slug }) => (
          <Pill key={`${group}:${slug}`} label={taxonomyLabel(t, group, slug)} size="md" />
        ))}
        {onChange ? (
          <Pill
            label={`+ ${t('taxonomy.editTags')}`}
            tone="neutral"
            size="md"
            onPress={editorSheet.present}
            accessibilityLabel={t('taxonomy.editTags')}
          />
        ) : null}
      </View>
      {onChange ? <TaxonomyEditorSheet sheet={editorSheet} taxonomy={taxonomy} onChange={onChange} /> : null}
    </>
  )
}

export default memo(TaxonomySection)
