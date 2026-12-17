import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ConfirmDialog from '../../components/ConfirmDialog'
import { useAuth } from '../../context/useAuth'

interface LogoutEverywhereDialogProps {
  isOpen: boolean
  onClose: () => void
}

/** Confirms, then revokes every session of the account and ends this one. */
const LogoutEverywhereDialog = ({
  isOpen,
  onClose,
}: LogoutEverywhereDialogProps) => {
  const { t } = useTranslation()
  const { logoutAll } = useAuth()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const busyRef = useRef(false)

  const handleConfirm = useCallback(async () => {
    if (busyRef.current) return

    busyRef.current = true
    setBusy(true)
    setFailed(false)
    try {
      await logoutAll()
    } catch {
      setFailed(true)
      busyRef.current = false
      setBusy(false)
    }
  }, [logoutAll])

  const handleClose = useCallback(() => {
    setFailed(false)
    onClose()
  }, [onClose])

  return (
    <ConfirmDialog
      isOpen={isOpen}
      title={t('settings.logOutEverywhereConfirmTitle')}
      body={t('settings.logOutEverywhereConfirmBody')}
      confirmLabel={t('settings.logOutEverywhereConfirm')}
      error={failed ? t('settings.logOutEverywhereFailed') : null}
      busy={busy}
      onConfirm={handleConfirm}
      onClose={handleClose}
    />
  )
}

export default LogoutEverywhereDialog
