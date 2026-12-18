import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'

/** One screen-reader-only "Loading" for a page whose many small placeholders wait for the same data. */
const LoadingAnnouncement = () => (
  <SkeletonRegion className="sr-only">{null}</SkeletonRegion>
)

export default LoadingAnnouncement
