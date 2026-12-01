import { memo, useCallback, useMemo } from 'react'
import { Pressable } from 'react-native'
import { AppText } from '../../components/ui'
import { lightHaptic } from '../../components/ui/haptics'
import type { TypographyVariant } from '../../theme'

interface AuthLinkProps {
  label: string
  onPress: () => void
  variant?: TypographyVariant
  disabled?: boolean
}

const HIT_SLOP = 12

const AuthLink = ({ label, onPress, variant = 'button', disabled }: AuthLinkProps) => {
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
      <AppText variant={variant} tone="actionText">
        {label}
      </AppText>
    </Pressable>
  )
}

export default memo(AuthLink)
