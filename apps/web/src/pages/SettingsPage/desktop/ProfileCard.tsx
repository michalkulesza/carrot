import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { AuthUser, RecipeStats } from '@carrot/shared/types'
import { getInitials } from '@carrot/shared/utils/initials'
import RowButton from './RowButton'

interface StatTileProps {
  value: string | number | null
  label: string
}

const StatTile = ({ value, label }: StatTileProps) => (
  <div className="flex flex-col gap-0.5 rounded-2xl bg-control px-4 py-3">
    <span className="text-2xl font-extrabold tracking-[-0.02em] text-ink tabular-nums">
      {value ?? '–'}
    </span>
    <span className="text-[12.5px] font-semibold text-ink-tertiary">
      {label}
    </span>
  </div>
)

interface ProfileCardProps {
  user: AuthUser | null
  stats: RecipeStats | null
  onEditProfile: () => void
}

const ProfileCard = ({ user, stats, onEditProfile }: ProfileCardProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const name = user?.nickname || user?.email.split('@')[0] || ''

  return (
    <div className="rounded-[20px] border border-line bg-surface-raised p-5 shadow-segment">
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-action text-lg font-extrabold text-action-foreground"
        >
          {getInitials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-extrabold tracking-[-0.01em] text-ink">
            {name}
          </p>
          <p className="truncate text-[13.5px] text-ink-tertiary">
            {user?.email}
          </p>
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
          label={t('settings.recipesLabel')}
        />
        <StatTile
          value={stats?.total_ingredients ?? null}
          label={t('settings.ingredientsLabel')}
        />
        <StatTile
          value={stats?.avg_kcal ?? null}
          label={t('settings.avgKcal')}
        />
      </div>
    </div>
  )
}

export default ProfileCard
