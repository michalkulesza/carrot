import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import {
  useTimers,
  formatDurationLabel,
  type TimerEntry,
} from '../context/useTimers'
import { useRouteNavigation } from '../routing/useRouteNavigation'
import Modal from './AnimatedModal'
import ModalTitle from './ModalTitle'

interface ExpiredTimerItemProps {
  timer: TimerEntry
  onGoToStep: (timer: TimerEntry) => void
}

const ExpiredTimerItem = ({ timer, onGoToStep }: ExpiredTimerItemProps) => {
  const { t, i18n } = useTranslation()

  const handlePress = useCallback(() => {
    onGoToStep(timer)
  }, [onGoToStep, timer])

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-surface-card p-3">
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="shrink-0 w-6 h-6 rounded-full bg-success-tint text-success-ink flex items-center justify-center text-xs font-bold mt-0.5"
        >
          ✓
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink leading-snug">
            {timer.recipeTitle}
          </p>
          <p className="text-xs text-ink-secondary mt-0.5">
            {t('common.step')} {timer.stepIndex + 1} ·{' '}
            {formatDurationLabel(timer.totalSeconds, i18n.language)}
          </p>
          <p className="text-xs text-ink-tertiary mt-0.5 leading-snug line-clamp-2">
            {timer.stepText}
          </p>
        </div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="w-full"
        onPress={handlePress}
      >
        {t('common.goToStep')}
      </Button>
    </div>
  )
}

const ExpiredTimersModal = () => {
  const { expiredQueue, dismissExpired } = useTimers()
  const { t } = useTranslation()
  const { openRecipe } = useRouteNavigation()

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) dismissExpired()
    },
    [dismissExpired]
  )

  const goToStep = useCallback(
    (timer: TimerEntry) => {
      dismissExpired()
      openRecipe(timer.recipeId, {
        step: {
          componentIndex: timer.componentIndex,
          stepIndex: timer.stepIndex,
        },
      })
    },
    [dismissExpired, openRecipe]
  )

  return (
    <Modal isOpen={expiredQueue.length > 0} onOpenChange={handleOpenChange}>
      <ModalContainer
        size="sm"
        scroll="inside"
        className="!rounded-xl overflow-hidden"
      >
        <ModalDialog className="max-h-[calc(100dvh-2rem)] sm:max-h-150">
          <ModalHeader>
            <ModalTitle>
              {t('timers.timerDone', { count: expiredQueue.length })}
            </ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-3">
            {expiredQueue.map((timer) => (
              <ExpiredTimerItem
                key={timer.id}
                timer={timer}
                onGoToStep={goToStep}
              />
            ))}
          </ModalBody>
          <ModalFooter>
            <Button variant="primary" onPress={dismissExpired}>
              {t('common.ok')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default ExpiredTimersModal
