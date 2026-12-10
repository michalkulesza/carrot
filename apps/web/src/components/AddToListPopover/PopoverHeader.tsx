import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { proxyUrl } from '../../utils/imageUtils'
import ServesStepper from './ServesStepper'

interface PopoverHeaderProps {
  recipe: RecipeOut | undefined
  subtitle: string
  servings: number | null
  onServingsChange: (servings: number) => void
}

const PopoverHeader = ({
  recipe,
  subtitle,
  servings,
  onServingsChange,
}: PopoverHeaderProps) => {
  const { t } = useTranslation()
  const thumb = recipe ? proxyUrl(recipe.thumbnail_url) : null

  return (
    <div className="flex items-center gap-3 px-0.5 pb-1.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-control">
        {thumb && (
          <img src={thumb} alt="" className="h-full w-full object-cover" />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <b id="add-to-list-title" className="text-[15.5px] text-ink">
          {t('addToList.title')}
        </b>
        <span className="truncate text-[12.5px] text-ink-secondary">
          {subtitle}
        </span>
      </div>
      {servings !== null && (
        <ServesStepper servings={servings} onChange={onServingsChange} />
      )}
    </div>
  )
}

export default PopoverHeader
