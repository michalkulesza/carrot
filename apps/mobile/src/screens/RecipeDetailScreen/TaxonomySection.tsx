import { memo, useCallback, useMemo, useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { taxonomyEntries, taxonomyLabel, type RecipeTaxonomy } from '@carrot/shared/taxonomy'
import { TaxonomyPickerDrawer } from '../../components/TaxonomyPickerDrawer'
import { Pill } from '../../components/ui'
import { styles } from './styles'

interface TaxonomySectionProps {
  taxonomy: RecipeTaxonomy
  onChange?: (taxonomy: RecipeTaxonomy) => void
}

const TaxonomySection = ({ taxonomy, onChange }: TaxonomySectionProps) => {
  const { t } = useTranslation()
  const [pickerVisible, setPickerVisible] = useState(false)

  const entries = useMemo(() => taxonomyEntries(taxonomy), [taxonomy])

  const handleOpenPicker = useCallback(() => setPickerVisible(true), [])
  const handleClosePicker = useCallback(() => setPickerVisible(false), [])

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
            onPress={handleOpenPicker}
            accessibilityLabel={t('taxonomy.editTags')}
          />
        ) : null}
      </View>
      {onChange ? (
        <TaxonomyPickerDrawer
          visible={pickerVisible}
          taxonomy={taxonomy}
          onChange={onChange}
          onClose={handleClosePicker}
        />
      ) : null}
    </>
  )
}

export default memo(TaxonomySection)
