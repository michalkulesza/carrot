import { useMemo } from 'react'
import { AntDesign } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'
import { palette } from '../../theme'

interface GoogleSignInButtonProps {
  onPress: () => void
}

const GOOGLE_ICON_SIZE = 18
const GOOGLE_ICON_COLOR = palette.ink as unknown as string

const GoogleSignInButton = ({ onPress }: GoogleSignInButtonProps) => {
  const { t } = useTranslation()
  const googleIcon = useMemo(
    () => <AntDesign name="google" size={GOOGLE_ICON_SIZE} color={GOOGLE_ICON_COLOR} />,
    [],
  )

  return (
    <Button
      label={t('auth.continueWithGoogle')}
      variant="outline"
      size="xl"
      radiusKey="option"
      leading={googleIcon}
      fullWidth
      onPress={onPress}
    />
  )
}

export default GoogleSignInButton
