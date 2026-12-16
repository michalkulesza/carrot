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
  formatCountdown,
  type TimerEntry,
} from '../context/TimerContext'
import Modal from './AnimatedModal'
import ModalTitle from './ModalTitle'

interface InterruptedTimersListProps {
  timers: TimerEntry[]
}

const InterruptedTimersList = ({ timers }: InterruptedTimersListProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-allergen-ink">
        {t('timers.resumedAutomatically')}
      </p>
      {timers.map((timer) => (
        <div
          key={timer.id}
          className="flex items-center justify-between text-sm text-ink-secondary"
        >
          <span>
            <span className="font-medium">{timer.recipeTitle}</span> —{' '}
            {t('common.step')} {timer.stepIndex + 1}
          </span>
          <span className="font-mono text-xs tabular-nums text-ink-tertiary">
            {formatCountdown(timer.remainingAtStart)}
          </span>
        </div>
      ))}
    </div>
  )
}

interface ExpiredTimersListProps {
  timers: TimerEntry[]
}

const ExpiredTimersList = ({ timers }: ExpiredTimersListProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-success-ink">
        {t('timers.finishedWhileAway')}
      </p>
      {timers.map((timer) => (
        <p key={timer.id} className="text-sm text-ink-secondary">
          <span className="font-medium">{timer.recipeTitle}</span> —{' '}
          {t('common.step')} {timer.stepIndex + 1}
        </p>
      ))}
    </div>
  )
}

const ResumeTimersModal = () => {
  const { resumeInfo, confirmResume, confirmClear } = useTimers()
  const { t } = useTranslation()

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) confirmResume()
    },
    [confirmResume]
  )

  const { interrupted, expired } = resumeInfo ?? {
    interrupted: [],
    expired: [],
  }

  return (
    <Modal isOpen={!!resumeInfo} onOpenChange={handleOpenChange}>
      <ModalContainer size="sm" className="!rounded-xl overflow-hidden">
        <ModalDialog>
          <ModalHeader>
            <ModalTitle>{t('timers.running')}</ModalTitle>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-4">
            {interrupted.length > 0 && (
              <InterruptedTimersList timers={interrupted} />
            )}
            {expired.length > 0 && <ExpiredTimersList timers={expired} />}
          </ModalBody>
          <ModalFooter>
            <Button variant="tertiary" onPress={confirmClear}>
              {t('common.clearAll')}
            </Button>
            <Button variant="primary" onPress={confirmResume}>
              {t('common.ok')}
            </Button>
          </ModalFooter>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default ResumeTimersModal
