import { memo } from 'react'
import { Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { useAnnounce } from '../../hooks/useAnnounce'
import { useMotion } from '../../theme'
import { Button, Notice } from '../ui'
import { styles } from './styles'

interface AddFooterProps {
  ctaLabel: string
  isPlanned: boolean
  confirmationLabel: string | null
  canUndo: boolean
  failedAction: 'add' | 'remove' | null
  onAdd: () => void
  onUndo: () => void
}

const AddFooter = ({ ctaLabel, isPlanned, confirmationLabel, canUndo, failedAction, onAdd, onUndo }: AddFooterProps) => {
  const { t } = useTranslation()
  const motion = useMotion()

  const undoAction = canUndo ? { label: t('common.undo'), onPress: onUndo } : undefined
  const failedMessage = failedAction === 'remove' ? t('mealPlan.removeFailed') : t('mealPlan.addFailed')
  const announcement = failedAction ? failedMessage : confirmationLabel

  useAnnounce(announcement)

  return (
    <View style={styles.footer}>
      {confirmationLabel ? (
        <Animated.View style={styles.notice} entering={motion.entering} exiting={motion.exiting}>
          <Notice tone="success" action={undoAction}>
            <Text style={styles.noticeSuccess}>{confirmationLabel}</Text>
          </Notice>
        </Animated.View>
      ) : null}
      {failedAction ? (
        <Animated.View style={styles.notice} entering={motion.entering} exiting={motion.exiting}>
          <Notice tone="error">
            <Text style={styles.noticeError}>{failedMessage}</Text>
          </Notice>
        </Animated.View>
      ) : null}
      <Button
        variant={isPlanned ? 'secondary' : 'primary'}
        size="xl"
        fullWidth
        disabled={isPlanned}
        label={ctaLabel}
        onPress={onAdd}
      />
    </View>
  )
}

export default memo(AddFooter)
