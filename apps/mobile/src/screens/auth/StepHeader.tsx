import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { AppText } from '../../components/ui'
import { space } from '../../theme'

interface StepHeaderProps {
  title: string
  subtitle?: string
}

const StepHeader = ({ title, subtitle }: StepHeaderProps) => (
  <View style={styles.container}>
    <AppText variant="recipeTitle" accessibilityRole="header">
      {title}
    </AppText>
    {subtitle ? (
      <AppText variant="body" tone="textSecondary">
        {subtitle}
      </AppText>
    ) : null}
  </View>
)

const styles = StyleSheet.create({
  container: { gap: space.sm },
})

export default memo(StepHeader)
