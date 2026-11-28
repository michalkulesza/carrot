import { memo, useMemo } from 'react'
import { Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import FrostedSurface from '../../components/ui/FrostedSurface'
import { palette } from '../../theme'
import { styles } from './styles'

export const EditHeaderTitle = memo(({ dirty }: { dirty: boolean }) => {
  const { t } = useTranslation()

  const label = dirty ? `● ${t('recipes.unsavedChanges')}` : t('recipes.noChanges')
  const textStyle = useMemo(
    () => [styles.editStatusText, { color: dirty ? palette.action : palette.textTertiary }],
    [dirty],
  )

  return (
    <View style={styles.editStatusPill} accessibilityLiveRegion="polite">
      <FrostedSurface />
      <Text style={textStyle}>{label}</Text>
    </View>
  )
})
