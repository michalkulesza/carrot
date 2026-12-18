import AddBarSkeleton from '../AddBarSkeleton'
import ProgressCardSkeleton from '../ProgressCardSkeleton'
import WebAisleCardSkeleton from '../WebAisleCardSkeleton'

const AISLE_ROW_COUNTS = [4, 3, 2, 3]

/** Decorative twin of the desktop main column: add bar, progress card and the two columns of aisle cards. */
const DesktopSkeleton = () => (
  <>
    <AddBarSkeleton />
    <ProgressCardSkeleton />
    <div className="columns-2 gap-4">
      {AISLE_ROW_COUNTS.map((rows, index) => (
        <WebAisleCardSkeleton key={index} rows={rows} seed={index} />
      ))}
    </div>
  </>
)

export default DesktopSkeleton
