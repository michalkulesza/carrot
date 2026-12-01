import { memo, useCallback, useMemo } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { AppText } from '../../components/ui'
import { lightHaptic } from '../../components/ui/haptics'
import type { TypographyVariant } from '../../theme'

interface GlassLinkProps {
  label: string
  onPress: () => void
  variant?: TypographyVariant
  disabled?: boolean
}

const HIT_SLOP = 12

const GlassLink = ({ label, onPress, variant = 'meta', disabled }: GlassLinkProps) => {
  const handlePress = useCallback(() => {
    lightHaptic()
    onPress()
  }, [onPress])

  const accessibilityState = useMemo(() => ({ disabled }), [disabled])

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      hitSlop={HIT_SLOP}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityState={accessibilityState}
    >
      <AppText variant={variant} tone="glassLink" style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  label: { fontWeight: '600' },
})

export default memo(GlassLink)
