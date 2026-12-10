import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { siteFromUrl } from './helpers'

interface PreviewHeaderProps {
  recipe: RecipeOut
}

const PreviewHeader = ({ recipe }: PreviewHeaderProps) => {
  const { t } = useTranslation()
  const name = recipe.added_by ?? recipe.creator_handle
  const site = siteFromUrl(recipe.source_url)
  const credit = [
    name ? t('preview.addedBy', { name }) : null,
    site ? t('preview.from', { site }) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-[30px] font-extrabold leading-[1.1] tracking-[-0.03em] text-ink">
        {recipe.title}
      </h2>
      {credit && <p className="text-sm text-ink-secondary">{credit}</p>}
    </div>
  )
}

export default PreviewHeader
