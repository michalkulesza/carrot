import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { openFeedbackForm } from '../../../components/Sidebar/HelpMenu/openFeedbackForm'
import { ICON_FILE, ICON_HELP } from './icons'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SettingsSection from './SettingsSection'

const PRIVACY_POLICY_URL = 'https://carrot.xcxz.xyz/privacy-policy'

const HelpCard = () => {
  const { t } = useTranslation()
  const openingRef = useRef(false)

  const handleFeedback = useCallback(async () => {
    if (openingRef.current) return

    openingRef.current = true
    try {
      if (!(await openFeedbackForm())) {
        toast.danger(t('help.feedbackUnavailable'), { timeout: 4000 })
      }
    } finally {
      openingRef.current = false
    }
  }, [t])

  return (
    <SettingsSection id="help" label={t('settings.help')}>
      <SettingsCard>
        <SettingsRow
          iconPath={ICON_HELP}
          title={t('nav.helpFeedback')}
          onClick={handleFeedback}
        />
        <SettingsRow
          iconPath={ICON_FILE}
          title={t('settings.privacyPolicy')}
          href={PRIVACY_POLICY_URL}
        />
      </SettingsCard>
    </SettingsSection>
  )
}

export default HelpCard
