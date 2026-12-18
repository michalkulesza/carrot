import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation } from '@tanstack/react-query'
import { toast } from '@heroui/react'
import { analytics } from '@carrot/shared/analytics'
import type { HouseholdOut } from '@carrot/shared/types'
import HouseholdsLoadError from '../../../components/HouseholdsLoadError'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import { useHousehold } from '../../../context/useHousehold'
import CreateHouseholdModal from '../CreateHouseholdModal'
import InvitationsSection from '../InvitationsSection'
import HouseholdRow from './HouseholdRow'
import { ICON_PLUS, ICON_USERS } from './icons'
import JoinHouseholdModal from './JoinHouseholdModal'
import LeaveHouseholdModal from './LeaveHouseholdModal'
import RowButton from './RowButton'
import SettingsRowSkeleton from './SettingsRowSkeleton'
import SettingsCard from './SettingsCard'
import SettingsSection from './SettingsSection'

const HouseholdsCard = () => {
  const { t } = useTranslation()
  const {
    households,
    isLoadingHouseholds,
    isHouseholdsError,
    retryHouseholds,
    activeHouseholdId,
    switchHousehold,
    refetchHouseholds,
  } = useHousehold()
  const [createOpen, setCreateOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [leaving, setLeaving] = useState<HouseholdOut | null>(null)
  const switchingRef = useRef(false)

  const switchMutation = useMutation({
    mutationFn: switchHousehold,
    onSuccess: () =>
      analytics.track('household_switched', { source: 'settings' }),
    onError: () =>
      toast.danger(t('households.switchFailed'), { timeout: 3000 }),
    onSettled: () => {
      switchingRef.current = false
    },
  })
  const { mutate: switchTo } = switchMutation

  const handleSwitch = useCallback(
    (household: HouseholdOut) => {
      if (switchingRef.current) return

      switchingRef.current = true
      switchTo(household.id)
    },
    [switchTo]
  )

  const handleCreateClose = useCallback(() => setCreateOpen(false), [])
  const handleJoinClose = useCallback(() => setJoinOpen(false), [])
  const handleLeaveClose = useCallback(() => setLeaving(null), [])

  return (
    <SettingsSection id="households" label={t('settings.households')}>
      <InvitationsSection />
      <SettingsCard>
        {isLoadingHouseholds ? (
          <SettingsRowSkeleton withButton />
        ) : isHouseholdsError ? (
          <HouseholdsLoadError
            className="px-4.5 py-4"
            onRetry={retryHouseholds}
          />
        ) : households.length === 0 ? (
          <p className="px-4.5 py-4 text-sm text-ink-tertiary">
            {t('settings.noHouseholds')}
          </p>
        ) : (
          <ul className="[&>*+*]:border-t [&>*+*]:border-line">
            {households.map((household) => (
              <li key={household.id}>
                <HouseholdRow
                  household={household}
                  isCurrent={household.id === activeHouseholdId}
                  switching={switchMutation.isPending}
                  onSwitch={handleSwitch}
                  onLeave={setLeaving}
                />
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2 px-4.5 py-3">
          <RowButton onClick={() => setCreateOpen(true)}>
            <ContextMenuIcon path={ICON_PLUS} size={14} />
            {t('settings.newHouseholdButton')}
          </RowButton>
          <RowButton onClick={() => setJoinOpen(true)}>
            <ContextMenuIcon path={ICON_USERS} size={14} />
            {t('settings.joinWithCode')}
          </RowButton>
        </div>
      </SettingsCard>

      <CreateHouseholdModal
        isOpen={createOpen}
        onClose={handleCreateClose}
        onCreated={refetchHouseholds}
      />
      <JoinHouseholdModal isOpen={joinOpen} onClose={handleJoinClose} />
      <LeaveHouseholdModal household={leaving} onClose={handleLeaveClose} />
    </SettingsSection>
  )
}

export default HouseholdsCard
