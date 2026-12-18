import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { AuthUser, RecipeStats } from '@carrot/shared/types'
import { getInitials } from '@carrot/shared/utils/initials'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import RowButton from './RowButton'

interface StatTileProps {
  value: string | number | null
  label: string
  isLoading: boolean
}

const StatTile = ({ value, label, isLoading }: StatTileProps) => (
  <div className="flex flex-col gap-0.5 rounded-2xl bg-control px-4 py-3">
    {isLoading ? (
      <SkeletonText
        className="text-title font-extrabold tracking-title"
        width="w-10"
        tone="sidebar"
      />
    ) : (
      <span className="text-title font-extrabold tracking-title text-ink tabular-nums">
        {value ?? '–'}
      </span>
    )}
    <span className="text-xs font-semibold text-ink-tertiary">{label}</span>
  </div>
)

interface ProfileCardProps {
  user: AuthUser | null
  stats: RecipeStats | null
  /** The stats are still loading (a null `stats` otherwise means they failed). */
  isStatsLoading: boolean
  onEditProfile: () => void
}

const ProfileCard = ({
  user,
  stats,
  isStatsLoading,
  onEditProfile,
}: ProfileCardProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const name = user?.nickname || user?.email.split('@')[0] || ''

  return (
    <div className="rounded-card border border-line bg-surface-raised p-5 shadow-segment">
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-action text-subtitle font-extrabold text-action-foreground"
        >
          {getInitials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-subtitle font-extrabold tracking-snug text-ink">
            {name}
          </p>
          <p className="truncate text-meta text-ink-tertiary">{user?.email}</p>
        </div>
        <RowButton onClick={onEditProfile}>
          {t('settingsPage.editProfile')}
        </RowButton>
        <RowButton
          tone="accent"
          onClick={() => navigate('/settings/my-recipes')}
        >
          {t('settings.myRecipes')}
        </RowButton>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <StatTile
          value={stats?.total_recipes ?? null}
          isLoading={isStatsLoading}
          label={t('settings.recipesLabel')}
        />
        <StatTile
          value={stats?.total_ingredients ?? null}
          isLoading={isStatsLoading}
          label={t('settings.ingredientsLabel')}
        />
        <StatTile
          value={stats?.avg_kcal ?? null}
          isLoading={isStatsLoading}
          label={t('settings.avgKcal')}
        />
      </div>
    </div>
  )
}

export default ProfileCard
