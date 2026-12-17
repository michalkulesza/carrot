import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import LogoutEverywhereDialog from './LogoutEverywhereDialog'

interface AccountSectionProps {
  loggingOut: boolean
  onLogoutClick: () => void
}

const AccountSection = ({ loggingOut, onLogoutClick }: AccountSectionProps) => {
  const { t } = useTranslation()
  const [everywhereOpen, setEverywhereOpen] = useState(false)

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
        {t('settings.account')}
      </h2>
      <div className="flex flex-wrap gap-2 rounded-xl border border-line bg-surface-raised p-4">
        <Button
          size="sm"
          variant="danger-soft"
          onPress={onLogoutClick}
          isPending={loggingOut}
        >
          {loggingOut ? t('settings.loggingOut') : t('settings.logOut')}
        </Button>
        <Button
          size="sm"
          variant="danger-soft"
          onPress={() => setEverywhereOpen(true)}
        >
          {t('settings.logOutEverywhere')}
        </Button>
      </div>
      <LogoutEverywhereDialog
        isOpen={everywhereOpen}
        onClose={() => setEverywhereOpen(false)}
      />
    </section>
  )
}

export default AccountSection
