import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText, IconButton } from '../../components/ui'
import { space } from '../../theme'

interface StepHeaderProps {
  title: string
  onBack: () => void
}

const StepHeader = ({ title, onBack }: StepHeaderProps) => {
  const { t } = useTranslation()

  return (
    <View style={styles.row}>
      <IconButton icon="chevron.left" variant="glass" onPress={onBack} accessibilityLabel={t('common.back')} />
      <AppText variant="sheetTitle" tone="glassInk" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1 },
})

export default memo(StepHeader)
