import { useMemo } from 'react'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { palette } from '../../theme'
import { useAppleSignInAvailable } from './useAppleSignInAvailable'

interface AppleSignInButtonProps {
  onPress: () => void
}

const APPLE_ICON_SIZE = 18
const APPLE_ICON_COLOR = palette.background as unknown as string

const AppleSignInButton = ({ onPress }: AppleSignInButtonProps) => {
  const { t } = useTranslation()
  const available = useAppleSignInAvailable()

  const appleIcon = useMemo(
    () => <SymbolView name="apple.logo" size={APPLE_ICON_SIZE} tintColor={APPLE_ICON_COLOR} />,
    [],
  )

  if (!available) return null

  return (
    <Button
      label={t('auth.continueWithApple')}
      variant="dark"
      size="xl"
      radiusKey="option"
      leading={appleIcon}
      fullWidth
      onPress={onPress}
    />
  )
}

export default AppleSignInButton
