import { useTranslation } from 'react-i18next'
import FeatureCard from '../../FeatureCard'
import { LinkIcon } from '../../Icons'

const LinkedRecipesCard = () => {
  const { t } = useTranslation()

  return (
    <FeatureCard
      label={t('auth.features.linkedRecipes.label')}
      icon={<LinkIcon />}
      accentClassName="bg-blue-100 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300"
    >
      <div className="flex flex-col">
        <div className="flex items-center gap-2.5">
          <span className="size-9.5 shrink-0 rounded-field bg-linear-to-br from-green-300 to-green-600" />
          <span className="text-sm leading-tight font-extrabold">
            {t('auth.features.linkedRecipes.recipe')}
          </span>
        </div>
        <div className="flex h-5.5 items-center gap-2 pl-4.5">
          <span className="h-full w-0.5 bg-blue-200 dark:bg-blue-400/30" />
          <span className="text-label font-extrabold text-blue-700 dark:text-blue-300">
            {t('auth.features.linkedRecipes.uses')}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="flex size-9.5 shrink-0 items-center justify-center rounded-field bg-green-100 font-extrabold text-green-700 dark:bg-green-400/20 dark:text-green-300">
            P
          </span>
          <span className="text-sm leading-tight font-extrabold">
            {t('auth.features.linkedRecipes.component')}
          </span>
        </div>
      </div>
    </FeatureCard>
  )
}

export default LinkedRecipesCard
