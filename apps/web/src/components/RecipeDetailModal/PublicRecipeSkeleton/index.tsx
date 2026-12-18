import { useTranslation } from 'react-i18next'
import SkeletonRegion from '../../Skeleton/SkeletonRegion'
import PublicRecipeContentSkeleton from '../PublicRecipeContentSkeleton'

/** The signed-out shared recipe page while it loads: the real header shape, then the content placeholders. */
const PublicRecipeSkeleton = () => {
  const { t } = useTranslation()

  return (
    <SkeletonRegion className="w-full md:my-2 md:rounded-xl md:shadow-sm">
      <article className="bg-surface-page">
        <header className="sticky top-0 z-sticky flex items-center justify-between border-b border-line bg-surface-raised px-5 py-4 md:px-8">
          <span className="flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="h-7 w-7 rounded-lg" />
            <span className="text-subtitle font-bold tracking-tight">
              Carrot
            </span>
          </span>
          <span className="rounded-lg bg-action px-3 py-2 text-sm font-medium text-action-foreground">
            {t('publicShare.register')}
          </span>
        </header>
        <PublicRecipeContentSkeleton />
      </article>
    </SkeletonRegion>
  )
}

export default PublicRecipeSkeleton
