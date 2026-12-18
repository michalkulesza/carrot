import SkeletonText from '../Skeleton/SkeletonText'

interface PageHeaderSkeletonProps {
  title: string
}

/** Decorative twin of `PageHeader` while the household loads: real title, placeholder household line. */
const PageHeaderSkeleton = ({ title }: PageHeaderSkeletonProps) => (
  <header className="sticky top-0 z-sticky border-b border-line bg-background pt-[env(safe-area-inset-top)] md:rounded-t-xl">
    <div className="flex items-center justify-between px-4 md:px-6 h-14 max-w-lg mx-auto md:max-w-none md:mx-0">
      <div className="flex-1 min-w-0 text-left md:hidden">
        <p className="text-title font-bold leading-tight truncate">{title}</p>
        <SkeletonText className="text-label leading-tight" width="w-24" />
      </div>
      <p className="hidden md:block text-title font-bold leading-tight truncate shrink-0">
        {title}
      </p>
    </div>
  </header>
)

export default PageHeaderSkeleton
