import AuthBrand from '../AuthBrand'
import AuthFormSkeleton from '../AuthFormSkeleton'
import { AUTH_CARD_CLASS, AUTH_MAIN_CLASS } from '../authFrame'
import SkeletonRegion from '../../Skeleton/SkeletonRegion'

interface AuthFrameSkeletonProps {
  pathname: string
}

/** The auth layout's frame and form placeholder, shown while the layout chunk itself loads. */
const AuthFrameSkeleton = ({ pathname }: AuthFrameSkeletonProps) => (
  <div className={AUTH_MAIN_CLASS}>
    <AuthBrand className="flex px-5.5 pt-5 lg:hidden" />
    <div className={AUTH_CARD_CLASS}>
      <AuthBrand className="hidden lg:flex" />
      <SkeletonRegion className="flex flex-col gap-4.5">
        <AuthFormSkeleton pathname={pathname} />
      </SkeletonRegion>
    </div>
  </div>
)

export default AuthFrameSkeleton
