import SkeletonText from '../../Skeleton/SkeletonText'

interface AuthHeadingSkeletonProps {
  /** Known title and subtitle; omitted ones become placeholder lines. */
  title?: string
  subtitle?: string
}

/** Same sizes as AuthHeading, but plain paragraphs: a skeleton never holds a heading. */
const AuthHeadingSkeleton = ({ title, subtitle }: AuthHeadingSkeletonProps) => (
  <div className="flex flex-col gap-1">
    {title ? (
      <p className="text-display font-extrabold leading-[1.15] text-ink">
        {title}
      </p>
    ) : (
      <SkeletonText
        width="w-2/3"
        className="text-display font-extrabold leading-[1.15]"
      />
    )}
    {subtitle ? (
      <p className="text-body font-semibold leading-[1.45] text-ink-secondary">
        {subtitle}
      </p>
    ) : (
      <SkeletonText
        width="w-5/6"
        className="text-body font-semibold leading-[1.45]"
      />
    )}
  </div>
)

export default AuthHeadingSkeleton
