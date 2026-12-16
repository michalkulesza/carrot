import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import SparkleIcon from '../../RecipesPage/RecipeSearch/SparkleIcon'
import SectionHeader from '../SectionHeader'
import { formatWeekdayLong } from '../helpers'
import { SKELETON } from '../styles'
import type { HomeWeek } from '../useHomeWeek'
import IdeaCard from './IdeaCard'
import { useIdeas } from './useIdeas'

interface IdeasSectionProps {
  week: HomeWeek
  recipes: readonly RecipeOut[]
  recipesLoading: boolean
  locale: string
}

const GRID = 'grid grid-cols-1 gap-3 xs:grid-cols-2 xl:grid-cols-4'

const IdeasSection = ({
  week,
  recipes,
  recipesLoading,
  locale,
}: IdeasSectionProps) => {
  const { t } = useTranslation()
  const headingId = useId()
  const { freeDay, ideas, counts, planningId, open, plan } = useIdeas(
    week,
    recipes,
    locale
  )

  if (recipesLoading || week.isLoading)
    return (
      <div role="status" aria-label={t('common.loading')} className={GRID}>
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className={`h-17 ${SKELETON}`} />
        ))}
      </div>
    )
  if (week.hasError || !freeDay || ideas.length === 0) return null

  const day = formatWeekdayLong(freeDay, locale)
  const title =
    freeDay === week.todayIso
      ? t('webHome.ideas.titleTonight')
      : t('webHome.ideas.title', { day })

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <SectionHeader
        id={headingId}
        title={title}
        aside={
          <p className="flex min-w-0 items-center gap-1 text-caption-lg text-ink-secondary">
            <SparkleIcon className="size-3.5 shrink-0 text-action-ink" />
            <span className="truncate">{t('webHome.ideas.caption')}</span>
          </p>
        }
      />
      <ul className={GRID}>
        {ideas.map((recipe) => (
          <IdeaCard
            key={recipe.id}
            recipe={recipe}
            cooks={counts[recipe.id] ?? 0}
            dayName={day}
            planDisabled={planningId !== null}
            onOpen={open}
            onPlan={(item) => void plan(item)}
          />
        ))}
      </ul>
    </section>
  )
}

export default IdeasSection
