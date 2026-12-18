import { ChevronDown } from 'react-feather'
import Skeleton from '../Skeleton'
import SkeletonText from '../Skeleton/SkeletonText'
import { getFadeClass } from './styles'

interface HouseholdButtonSkeletonProps {
  folded: boolean
}

const MEMBER_PLACEHOLDERS = [0, 1]

/** Decorative stand-in for HouseholdCard: same frame, avatar, name line and member row. */
const HouseholdButtonSkeleton = ({ folded }: HouseholdButtonSkeletonProps) => (
  <div className="flex w-full items-center gap-2.5 overflow-hidden rounded-2xl bg-sidebar-card py-1.25 pl-1.25 pr-2.5 shadow-sidebar-card">
    <Skeleton tone="sidebar" className="h-8.5 w-8.5 shrink-0 rounded-field" />
    <span
      className={`flex min-w-0 flex-1 flex-col gap-0.5 ${getFadeClass(folded)}`}
    >
      <SkeletonText tone="sidebar" width="w-24" className="text-sm font-bold" />
      <span className="flex -space-x-1.5">
        {MEMBER_PLACEHOLDERS.map((index) => (
          <Skeleton
            key={index}
            tone="sidebar"
            className="h-5 w-5 rounded-full border-2 border-sidebar-card"
          />
        ))}
      </span>
    </span>
    <ChevronDown
      size={16}
      aria-hidden="true"
      className={`shrink-0 text-sidebar-icon ${getFadeClass(folded)}`}
    />
  </div>
)

export default HouseholdButtonSkeleton
