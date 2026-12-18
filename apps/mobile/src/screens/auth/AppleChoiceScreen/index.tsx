import { StyleSheet } from 'react-native'
import { Redirect } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { AppText, Button } from '../../../components/ui'
import { space } from '../../../theme'
import AuthStep from '../AuthStep'
import GoogleSignInButton from '../GoogleSignInButton'
import InlineError from '../InlineError'
import OrDivider from '../OrDivider'
import StepHeader from '../StepHeader'
import { useAppleChoice } from './useAppleChoice'

const AppleChoiceScreen = () => {
  const { t } = useTranslation()
  const { isSignedIn, pendingApple, notice, error, creating, handleCreate, handleEmail, handleGoogle, handleStartAgain } =
    useAppleChoice()

  if (!pendingApple && !notice) return isSignedIn ? null : <Redirect href="/(auth)/welcome" />

  if (notice) {
    return (
      <AuthStep underHeader centered>
        <StepHeader title={t('auth.appleChoice.title')} subtitle={t(`auth.appleChoice.${notice}`)} />
        <Button label={t('auth.appleChoice.startAgain')} size="xl" radiusKey="option" fullWidth onPress={handleStartAgain} />
      </AuthStep>
    )
  }

  const canCreate = pendingApple?.canCreate === true

  return (
    <AuthStep underHeader centered>
      <StepHeader title={t('auth.appleChoice.title')} subtitle={t('auth.appleChoice.body')} />
      {canCreate ? (
        <>
          <Button
            label={t('auth.appleChoice.create')}
            size="xl"
            radiusKey="option"
            fullWidth
            loading={creating}
            onPress={handleCreate}
          />
          <OrDivider />
          <AppText variant="bodyLarge" accessibilityRole="header">
            {t('auth.appleChoice.haveAccount')}
          </AppText>
          <AppText variant="meta" tone="textSecondary" style={styles.hint}>
            {t('auth.appleChoice.haveAccountHint')}
          </AppText>
        </>
      ) : (
        <AppText variant="body" tone="textSecondary">
          {t('auth.appleChoice.noEmail')}
        </AppText>
      )}
      <Button
        label={t('auth.appleChoice.email')}
        variant="outline"
        size="xl"
        radiusKey="option"
        fullWidth
        onPress={handleEmail}
      />
      <GoogleSignInButton onPress={handleGoogle} />
      <InlineError message={error} />
    </AuthStep>
  )
}

const styles = StyleSheet.create({
  hint: { marginTop: -space.sm },
})

export default AppleChoiceScreen
