import { useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import HouseholdsLoadError from '../../components/HouseholdsLoadError'
import Skeleton from '../../components/Skeleton'
import SkeletonText from '../../components/Skeleton/SkeletonText'

interface HouseholdsSectionProps {
  households: HouseholdOut[]
  /** The households are still loading: show a row placeholder instead of "no households". */
  isLoading: boolean
  /** The households could not be loaded: offer a retry instead of "no households". */
  isError: boolean
  onRetry: () => void
  activeHouseholdId: string | null
  onCreateNew: () => void
  onManage: (household: HouseholdOut) => void
}

const HouseholdsSection = ({
  households,
  isLoading,
  isError,
  onRetry,
  activeHouseholdId,
  onCreateNew,
  onManage,
}: HouseholdsSectionProps) => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
          {t('settings.households')}
        </h2>
        <Button size="sm" variant="secondary" onPress={onCreateNew}>
          {t('settings.newHousehold')}
        </Button>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-line bg-surface-raised p-3 flex items-center gap-3">
          <Skeleton className="w-4 h-4 rounded-full shrink-0" />
          <div className="flex-1 min-w-0">
            <SkeletonText className="text-sm font-medium" width="w-32" />
            <SkeletonText className="text-xs" width="w-16" />
          </div>
          <Skeleton className="h-8 w-20 shrink-0 rounded-lg" />
        </div>
      ) : isError ? (
        <HouseholdsLoadError
          className="rounded-xl border border-line bg-surface-raised p-4"
          onRetry={onRetry}
        />
      ) : households.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface-raised p-4 text-sm text-ink-tertiary">
          {t('settings.noHouseholds')}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {households.map((h) => (
            <li
              key={h.id}
              className="rounded-xl border border-line bg-surface-raised p-3 flex items-center gap-3"
            >
              <span
                aria-hidden="true"
                className="w-4 h-4 rounded-full shrink-0"
                style={{ backgroundColor: h.color }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{h.name}</p>
                {h.id === activeHouseholdId && (
                  <p className="text-xs text-action-ink">
                    {t('settings.active')}
                  </p>
                )}
              </div>
              <Button
                size="sm"
                variant="secondary"
                onPress={() => onManage(h)}
                aria-label={`${t('settings.manage')}: ${h.name}`}
              >
                {t('settings.manage')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default HouseholdsSection
