import { memo } from 'react'
import { Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { palette } from '../../theme'
import { styles } from './styles'

export const EditHeaderTitle = memo(({ dirty }: { dirty: boolean }) => {
  const { t } = useTranslation()

  const status = dirty ? t('recipes.unsavedChanges') : t('recipes.noChanges')

  return (
    <View
      style={styles.editStatusPill}
      accessible
      accessibilityLabel={`${t('recipes.editing')}, ${status}`}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.editStatusTitle} numberOfLines={1}>
        {t('recipes.editing')}
      </Text>
      <Text style={styles.editStatusSubtitle} numberOfLines={1}>
        {dirty ? `● ${status}` : status}
      </Text>
    </View>
  )
})
