import SkeletonText from '../../../Skeleton/SkeletonText'
import ActionRowSkeleton from './ActionRowSkeleton'
import ChipsSkeleton from './ChipsSkeleton'
import SpecSheetSkeleton from './SpecSheetSkeleton'

const InfoPanelSkeleton = ({ desktop }: { desktop: boolean }) => (
  <>
    <div className="flex flex-col gap-2">
      <ChipsSkeleton />
      <div
        className={
          desktop
            ? 'text-title font-extrabold leading-[1.2]'
            : 'text-display font-extrabold leading-[1.2] tracking-snug'
        }
      >
        <SkeletonText width="w-11/12" />
      </div>
      <SkeletonText className="text-meta" width="w-3/5" />
    </div>
    <ActionRowSkeleton desktop={desktop} />
    <SpecSheetSkeleton desktop={desktop} />
  </>
)

export default InfoPanelSkeleton
