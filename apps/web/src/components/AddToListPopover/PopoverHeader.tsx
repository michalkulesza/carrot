import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import NetworkImage from '../NetworkImage'
import Skeleton from '../Skeleton'
import SkeletonText from '../Skeleton/SkeletonText'
import ServesStepper from './ServesStepper'

interface PopoverHeaderProps {
  recipe: RecipeOut | undefined
  /** The recipe is still being fetched: its title, photo and servings are placeholders. */
  loading?: boolean
  subtitle: string
  servings: number | null
  onServingsChange: (servings: number) => void
}

const PopoverHeader = ({
  recipe,
  loading = false,
  subtitle,
  servings,
  onServingsChange,
}: PopoverHeaderProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex items-center gap-3 px-0.5 pb-1.5">
      {loading ? (
        <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
      ) : recipe ? (
        <NetworkImage
          src={recipe.thumbnail_url}
          size="thumb"
          alt=""
          className="h-11 w-11 shrink-0 rounded-xl"
        />
      ) : (
        <span className="h-11 w-11 shrink-0 rounded-xl bg-control" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <b id="add-to-list-title" className="text-body text-ink">
          {t('addToList.title')}
        </b>
        {loading ? (
          <SkeletonText className="text-xs" width="w-2/3" />
        ) : (
          <span className="truncate text-xs text-ink-secondary">
            {subtitle}
          </span>
        )}
      </div>
      {loading && (
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-label font-bold uppercase text-ink-tertiary">
            {t('recipes.serves')}
          </span>
          <Skeleton className="h-8.5 w-24 rounded-[11px]" />
        </div>
      )}
      {servings !== null && (
        <ServesStepper servings={servings} onChange={onServingsChange} />
      )}
    </div>
  )
}

export default PopoverHeader
