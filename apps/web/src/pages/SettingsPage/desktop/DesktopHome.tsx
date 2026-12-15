import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeStats, UserPreferences } from '@carrot/shared/types'
import { useAuth } from '../../../context/AuthContext'
import { useDataTransfer } from '../useDataTransfer'
import { useSettingsHashScroll } from '../useSettingsHashScroll'
import AccountCard from './AccountCard'
import EditProfileModal from './EditProfileModal'
import HelpCard from './HelpCard'
import HouseholdsCard from './HouseholdsCard'
import KitchenCard from './KitchenCard'
import PreferencesCard from './PreferencesCard'
import PrivacyDataCard from './PrivacyDataCard'
import ProfileCard from './ProfileCard'
import ShoppingCard from './ShoppingCard'

interface DesktopHomeProps {
  stats: RecipeStats | null
  preferences: UserPreferences | null
  allergens: string[]
  scopeLabel: string
  onStatsRefresh: () => void
}

/** The main desktop Settings page: one centred column of cards. */
const DesktopHome = ({
  stats,
  preferences,
  allergens,
  scopeLabel,
  onStatsRefresh,
}: DesktopHomeProps) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [editOpen, setEditOpen] = useState(false)
  const data = useDataTransfer(onStatsRefresh)
  useSettingsHashScroll()

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-7 px-7 pb-12 pt-6 text-ink">
      <h1 className="text-[28px] font-extrabold tracking-[-0.03em]">
        {t('settings.title')}
      </h1>
      <section id="profile" tabIndex={-1} className="focus:outline-none">
        <ProfileCard
          user={user}
          stats={stats}
          onEditProfile={() => setEditOpen(true)}
        />
      </section>
      <HouseholdsCard />
      <KitchenCard
        preferences={preferences}
        allergens={allergens}
        scopeLabel={scopeLabel}
      />
      <PreferencesCard preferences={preferences} />
      <ShoppingCard preferences={preferences} />
      <PrivacyDataCard
        exporting={data.exporting}
        importing={data.importing}
        importResult={data.importResult}
        error={data.error}
        fileRef={data.fileRef}
        onExport={data.handleExport}
        onChooseFile={data.handleChooseFile}
        onFileChange={data.handleFileChange}
      />
      <HelpCard />
      <AccountCard />
      <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} />
    </div>
  )
}

export default DesktopHome
