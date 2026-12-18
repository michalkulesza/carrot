import { useTranslation } from 'react-i18next'
import RecipeDetailLoadingView from '../RecipeDetailLoadingView'
import RecipeModalFrame from '../RecipeModalFrame'

interface RecipeDetailModalSkeletonProps {
  onClose: () => void
}

/** The recipe dialog while its data or code loads. Light: it must not pull in the real modal. */
const RecipeDetailModalSkeleton = ({
  onClose,
}: RecipeDetailModalSkeletonProps) => {
  const { t } = useTranslation()

  return (
    <RecipeModalFrame
      label={t('common.loading')}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <RecipeDetailLoadingView onClose={onClose} />
    </RecipeModalFrame>
  )
}

export default RecipeDetailModalSkeleton
