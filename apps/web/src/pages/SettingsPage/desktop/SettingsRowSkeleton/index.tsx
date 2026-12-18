import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import { SETTINGS_ROW_BASE } from '../settingsRowClasses'

interface SettingsRowSkeletonProps {
  /** A button-sized placeholder at the right (Manage, Switch...). */
  withButton?: boolean
  /** Rows without a sub-line (the leave row) are shorter. */
  withSub?: boolean
}

/** Decorative twin of `SettingsRow` with a tile, a title, a sub-line and an optional button. */
const SettingsRowSkeleton = ({
  withButton = false,
  withSub = true,
}: SettingsRowSkeletonProps) => (
  <div className={SETTINGS_ROW_BASE}>
    <Skeleton className="size-8.5 shrink-0 rounded-field" />
    <span className="min-w-0 flex-1">
      <SkeletonText className="text-sm font-semibold" width="w-32" />
      {withSub && (
        <SkeletonText className="mt-0.5 text-xs leading-snug" width="w-44" />
      )}
    </span>
    {withButton && <Skeleton className="h-8 w-20 shrink-0 rounded-field" />}
  </div>
)

export default SettingsRowSkeleton
