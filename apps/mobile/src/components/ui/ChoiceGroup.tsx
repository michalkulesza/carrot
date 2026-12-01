import { memo, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { space } from '../../theme'

interface ChoiceGroupProps {
  children: ReactNode
  accessibilityLabel?: string
}

const ChoiceGroup = ({ children, accessibilityLabel }: ChoiceGroupProps) => (
  <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.row}>
    {children}
  </View>
)

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
})

export default memo(ChoiceGroup)
