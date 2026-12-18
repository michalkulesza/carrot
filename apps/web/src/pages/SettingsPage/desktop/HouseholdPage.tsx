import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMembers } from '@carrot/shared/hooks/useMembers'
import { getInitials } from '@carrot/shared/utils/initials'
import HouseholdsLoadError from '../../../components/HouseholdsLoadError'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'
import { useAuth } from '../../../context/useAuth'
import { useHousehold } from '../../../context/useHousehold'
import { colorTileStyle } from '../../../utils/readableColor'
import HouseholdInviteCard from './HouseholdInviteCard'
import HouseholdMembersCard from './HouseholdMembersCard'
import HouseholdNameCard from './HouseholdNameCard'
import HouseholdPageSkeleton from './HouseholdPageSkeleton'
import { getHouseholdSubline } from './householdMeta'
import { ICON_LOGOUT } from './icons'
import LeaveHouseholdModal from './LeaveHouseholdModal'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SubPageLayout from './SubPageLayout'

const HouseholdPage = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { id } = useParams()
  const { user } = useAuth()
  const {
    households,
    isLoadingHouseholds,
    isHouseholdsError,
    activeHouseholdId,
    retryHouseholds,
  } = useHousehold()
  const { members, isLoading: membersLoading } = useMembers(id ?? null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const household = households.find((candidate) => candidate.id === id)
  const isAdmin =
    members.find((member) => member.user_id === user?.id)?.role === 'admin'

  if (!household) {
    if (isLoadingHouseholds)
      return (
        <SubPageLayout title={t('settings.householdTitle')}>
          <SkeletonRegion className="contents">
            <HouseholdPageSkeleton />
          </SkeletonRegion>
        </SubPageLayout>
      )
    if (isHouseholdsError)
      return (
        <SubPageLayout title={t('settings.householdTitle')}>
          <HouseholdsLoadError onRetry={retryHouseholds} />
        </SubPageLayout>
      )

    return (
      <SubPageLayout title={t('settings.householdTitle')}>
        <p className="text-sm text-ink-secondary">
          {t('settings.householdNotFound')}{' '}
          <Link to="/settings" className="font-bold text-action-ink underline">
            {t('settings.title')}
          </Link>
        </p>
      </SubPageLayout>
    )
  }

  return (
    <SubPageLayout title={t('settings.householdTitle')}>
      <div className="flex items-center gap-4 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-2xl text-subtitle font-extrabold"
          style={colorTileStyle(household.color)}
        >
          {getInitials(household.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-subtitle font-extrabold tracking-snug">
            {household.name}
          </p>
          <p className="text-meta text-ink-tertiary">
            {getHouseholdSubline(
              household,
              household.id === activeHouseholdId,
              t
            )}
          </p>
        </div>
      </div>

      <HouseholdMembersCard householdId={household.id} />
      <HouseholdInviteCard
        household={household}
        isAdmin={isAdmin}
        isAdminLoading={membersLoading}
      />
      {isAdmin && <HouseholdNameCard household={household} />}

      <SettingsCard>
        <SettingsRow
          tone="danger"
          iconPath={ICON_LOGOUT}
          title={t('settingsPage.household.leaveRow', { name: household.name })}
          onClick={() => setLeaveOpen(true)}
        />
      </SettingsCard>
      <LeaveHouseholdModal
        household={leaveOpen ? household : null}
        onClose={() => setLeaveOpen(false)}
        onLeft={() => navigate('/settings', { replace: true })}
      />
    </SubPageLayout>
  )
}

export default HouseholdPage
