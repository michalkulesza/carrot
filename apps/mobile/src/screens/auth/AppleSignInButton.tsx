import { useMemo } from 'react'
import { SymbolView } from 'expo-symbols'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { palette } from '../../theme'
import { isAppleSignInAvailable } from '../../utils/appleAuth'

interface AppleSignInButtonProps {
  onPress: () => void
}

const APPLE_ICON_SIZE = 18
const APPLE_ICON_COLOR = palette.background as unknown as string

const AppleSignInButton = ({ onPress }: AppleSignInButtonProps) => {
  const { t } = useTranslation()
  const { data: available } = useQuery({
    queryKey: ['apple-sign-in-available'],
    queryFn: isAppleSignInAvailable,
    // The query cache is persisted to disk, so a stale "unavailable" from an older binary must not stick.
    staleTime: 0,
  })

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
