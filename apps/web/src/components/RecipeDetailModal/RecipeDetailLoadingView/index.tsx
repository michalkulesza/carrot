import { useTranslation } from 'react-i18next'
import SkeletonRegion from '../../Skeleton/SkeletonRegion'
import { FOCUS_RING } from '../../../utils/focusRing'
import { ChevronDownIcon, CloseIcon } from '../PopupIcons'
import RecipeDetailSkeleton from '../RecipeDetailSkeleton'

interface RecipeDetailLoadingViewProps {
  onClose: () => void
}

/** The loading body of the recipe dialog: one announced region, with a real close button above it. */
const RecipeDetailLoadingView = ({ onClose }: RecipeDetailLoadingViewProps) => {
  const { t } = useTranslation()

  return (
    <div className="relative h-full">
      <SkeletonRegion className="h-full">
        <RecipeDetailSkeleton />
      </SkeletonRegion>
      {/* Sits where the real close control is: a round chevron over the photo on phones, the header cross on desktop. */}
      <button
        type="button"
        onClick={onClose}
        aria-label={t('common.close')}
        className={`absolute left-4 top-[max(1rem,env(safe-area-inset-top))] flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-surface-raised/[0.94] lg:left-auto lg:right-7 lg:top-5.5 lg:h-10 lg:w-10 lg:rounded-field lg:bg-transparent lg:text-ink-secondary lg:hover:bg-control ${FOCUS_RING}`}
      >
        <span className="flex lg:hidden">
          <ChevronDownIcon size={20} />
        </span>
        <span className="hidden lg:flex">
          <CloseIcon size={18} />
        </span>
      </button>
    </div>
  )
}

export default RecipeDetailLoadingView
