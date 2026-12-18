import { useCallback, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { toast } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import type {
  AllergenRecheckStatus,
  HouseholdOut,
  RecipeStats,
  UserPreferences,
} from '@carrot/shared/types'
import PageHeader from '../../components/PageHeader'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useAuth } from '../../context/useAuth'
import { useHousehold } from '../../context/useHousehold'
import { useCookingMode } from '../../context/useCookingMode'
import ProfileSection from './ProfileSection'
import StatsSection from './StatsSection'
import HouseholdsSection from './HouseholdsSection'
import InvitationsSection from './InvitationsSection'
import LoadingAnnouncement from './LoadingAnnouncement'
import MyRecipesSection from './MyRecipesSection'
import AllergiesSection from './AllergiesSection'
import AccountSection from './AccountSection'
import PreferencesSection from './PreferencesSection'
import PrivacySection from './PrivacySection'
import DataSection from './DataSection'
import TimerSettingsSection from './TimerSettingsSection'
import CreateHouseholdModal from './CreateHouseholdModal'
import ManageHouseholdModal from './ManageHouseholdModal'
import LogoutConfirmModal from './LogoutConfirmModal'
import { useAllergenSettings } from './useAllergenSettings'
import { useStatsLoading } from './useStatsLoading'
import { useDataTransfer } from './useDataTransfer'
import { useSettingsHashScroll } from './useSettingsHashScroll'

// Sticky PageHeader is h-14 plus the safe-area inset; keep anchored sections clear of it.
const SECTION_ANCHOR_CLASS =
  'scroll-mt-[calc(4.5rem+env(safe-area-inset-top))] focus:outline-none'

export interface SettingsPageProps {
  stats: RecipeStats | null
  allergenRecheckStatus: AllergenRecheckStatus | null
  onStatsRefresh: () => void
  preferences: UserPreferences | null
  onPreferencesChange: (prefs: UserPreferences) => void
}

const PhoneLayout = ({
  stats,
  allergenRecheckStatus,
  onStatsRefresh,
  preferences,
  onPreferencesChange,
}: SettingsPageProps) => {
  const { user, logout } = useAuth()
  const {
    households,
    isLoadingHouseholds,
    isHouseholdsError,
    retryHouseholds,
    activeHouseholdId,
    refetchHouseholds,
  } = useHousehold()
  const { isLoading: preferencesLoading } = usePreferences()
  const isStatsLoading = useStatsLoading()
  const { t } = useTranslation()
  const { enabled: wakeLockDefault, setEnabled: setWakeLockDefault } =
    useCookingMode()
  const [loggingOut, setLoggingOut] = useState(false)
  const loggingOutRef = useRef(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [managingHousehold, setManagingHousehold] =
    useState<HouseholdOut | null>(null)
  const data = useDataTransfer(onStatsRefresh)
  const {
    isLoading: allergensLoading,
    personal,
    household,
    avoided,
    summaryLabel,
    checksQueued,
    savePersonal,
    saveHousehold,
  } = useAllergenSettings(onPreferencesChange)

  const displayName = user?.nickname || user?.email || ''

  const handleLogoutConfirm = useCallback(async () => {
    if (loggingOutRef.current) return

    loggingOutRef.current = true
    setLogoutConfirmOpen(false)
    setLoggingOut(true)
    try {
      await logout()
    } catch {
      toast.danger(t('settings.logoutFailed'), { timeout: 3000 })
      loggingOutRef.current = false
      setLoggingOut(false)
    }
  }, [logout, t])

  const handleCreateOpen = useCallback(() => setCreateOpen(true), [])
  const handleCreateClose = useCallback(() => setCreateOpen(false), [])
  const handleLogoutClick = useCallback(() => setLogoutConfirmOpen(true), [])
  const handleLogoutConfirmClose = useCallback(
    () => setLogoutConfirmOpen(false),
    []
  )
  const handleManagingHouseholdClose = useCallback(
    () => setManagingHousehold(null),
    []
  )

  useSettingsHashScroll()

  return (
    <>
      <PageHeader title={t('settings.title')} />
      <div className="px-4 md:px-6 py-6 flex flex-col gap-6">
        {(preferencesLoading || isStatsLoading || isLoadingHouseholds) && (
          <LoadingAnnouncement />
        )}
        <section className={SECTION_ANCHOR_CLASS} id="profile" tabIndex={-1}>
          <ProfileSection
            displayName={displayName}
            nickname={user?.nickname}
            email={user?.email}
          />
        </section>

        <section className={SECTION_ANCHOR_CLASS} id="stats" tabIndex={-1}>
          <StatsSection stats={stats} isLoading={isStatsLoading} />
        </section>

        <InvitationsSection />

        <section className={SECTION_ANCHOR_CLASS} id="households" tabIndex={-1}>
          <HouseholdsSection
            households={households}
            isLoading={isLoadingHouseholds}
            isError={isHouseholdsError}
            onRetry={retryHouseholds}
            activeHouseholdId={activeHouseholdId}
            onCreateNew={handleCreateOpen}
            onManage={setManagingHousehold}
          />
        </section>

        <section className={SECTION_ANCHOR_CLASS} id="my-recipes" tabIndex={-1}>
          <MyRecipesSection
            households={households}
            activeHouseholdId={activeHouseholdId}
          />
        </section>

        <section className={SECTION_ANCHOR_CLASS} id="allergies" tabIndex={-1}>
          <AllergiesSection
            personal={personal}
            household={household}
            avoided={avoided}
            summaryLabel={summaryLabel}
            allergensLoading={allergensLoading}
            onSavePersonal={savePersonal}
            onSaveHousehold={saveHousehold}
            allergenRecheckStatus={checksQueued ? allergenRecheckStatus : null}
            autoSubstitute={preferences?.auto_substitute ?? false}
          />
        </section>

        <section className={SECTION_ANCHOR_CLASS} id="account" tabIndex={-1}>
          <AccountSection
            loggingOut={loggingOut}
            onLogoutClick={handleLogoutClick}
          />
        </section>

        <section
          className={SECTION_ANCHOR_CLASS}
          id="preferences"
          tabIndex={-1}
        >
          <PreferencesSection
            preferences={preferences}
            wakeLockDefault={wakeLockDefault}
            onWakeLockDefaultChange={setWakeLockDefault}
          />
        </section>

        <section className={SECTION_ANCHOR_CLASS} id="privacy" tabIndex={-1}>
          <PrivacySection />
        </section>

        <section className={SECTION_ANCHOR_CLASS} id="timers" tabIndex={-1}>
          <TimerSettingsSection />
        </section>

        <section className={SECTION_ANCHOR_CLASS} id="data" tabIndex={-1}>
          <DataSection
            exporting={data.exporting}
            importing={data.importing}
            importResult={data.importResult}
            fileRef={data.fileRef}
            onExport={data.handleExport}
            onChooseFile={data.handleChooseFile}
            onFileChange={data.handleFileChange}
          />
        </section>

        {data.error && (
          <div
            role="alert"
            className="bg-danger-tint text-danger-ink rounded-lg p-3 text-sm"
          >
            {data.error}
          </div>
        )}
      </div>

      <CreateHouseholdModal
        isOpen={createOpen}
        onClose={handleCreateClose}
        onCreated={refetchHouseholds}
      />

      <AnimatePresence>
        {managingHousehold && (
          <ManageHouseholdModal
            key="manage-household"
            household={managingHousehold}
            isOpen={!!managingHousehold}
            onClose={handleManagingHouseholdClose}
            onChanged={refetchHouseholds}
          />
        )}
      </AnimatePresence>

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onClose={handleLogoutConfirmClose}
        onConfirm={handleLogoutConfirm}
      />
    </>
  )
}

export default PhoneLayout
