import { useTranslation } from 'react-i18next'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import { SHOPPING_CATEGORIES } from '@carrot/shared/types'
import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import AllergenChips from '../../desktop/AllergenChips'
import HouseholdPageSkeleton from '../../desktop/HouseholdPageSkeleton'
import SettingsCard from '../../desktop/SettingsCard'
import SubPageFrameSkeleton from '../../desktop/SubPageFrameSkeleton'
import MyRecipeRowSkeleton from '../../MyRecipeRowSkeleton'

export type SettingsSubPage =
  | 'household'
  | 'allergies'
  | 'categories'
  | 'my-recipes'

interface SubPageSkeletonProps {
  page: SettingsSubPage
}

const MY_RECIPE_ROWS = 5
const CARD_CLASS =
  'flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-5 shadow-segment'

/** Desktop settings sub-page while it loads: the frame with the real title and a body shaped like the page. */
const SubPageSkeleton = ({ page }: SubPageSkeletonProps) => {
  const { t } = useTranslation()

  if (page === 'household')
    return (
      <SubPageFrameSkeleton title={t('settings.householdTitle')}>
        <HouseholdPageSkeleton />
      </SubPageFrameSkeleton>
    )

  if (page === 'allergies')
    return (
      <SubPageFrameSkeleton title={t('settings.allergiesTitle')}>
        <p className="rounded-2xl bg-allergen px-4 py-3 text-meta leading-relaxed text-allergen-ink">
          <SkeletonText width="w-full" />
          <SkeletonText width="w-2/3" />
        </p>
        <section className={CARD_CLASS}>
          <p className="flex items-center gap-2 text-body font-extrabold">
            {t('settings.allergensEu14')}
          </p>
          <AllergenChips
            keys={ALLERGEN_KEYS}
            namespace="allergens"
            selected={[]}
            isLoading
            groupLabel=""
            onToggle={noop}
          />
        </section>
        <section className={CARD_CLASS}>
          <p className="flex items-center gap-2 text-body font-extrabold">
            {t('settings.intolerances')}
          </p>
          <p className="text-meta text-ink-tertiary">
            {t('settingsPage.allergies.intoleranceExplain')}
          </p>
          <AllergenChips
            keys={INTOLERANCE_KEYS}
            namespace="intolerances"
            selected={[]}
            isLoading
            groupLabel=""
            onToggle={noop}
          />
        </section>
      </SubPageFrameSkeleton>
    )

  if (page === 'categories')
    return (
      <SubPageFrameSkeleton title={t('settings.shoppingCategories')}>
        <p className="text-meta text-ink-secondary">
          {t('settingsPage.categories.intro')}
        </p>
        <SettingsCard>
          {Array.from({ length: SHOPPING_CATEGORIES.length }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4.5 py-3.5">
              <Skeleton className="size-3 shrink-0 rounded-full" />
              <span className="min-w-0 flex-1">
                <SkeletonText className="text-sm font-semibold" width="w-28" />
              </span>
              <Skeleton className="h-8 w-19 shrink-0 rounded-field" />
              <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
            </div>
          ))}
        </SettingsCard>
      </SubPageFrameSkeleton>
    )

  return (
    <SubPageFrameSkeleton title={t('settings.myRecipes')}>
      <div className="flex flex-col gap-2">
        {Array.from({ length: MY_RECIPE_ROWS }, (_, index) => (
          <MyRecipeRowSkeleton key={index} />
        ))}
      </div>
    </SubPageFrameSkeleton>
  )
}

const noop = () => {}

export default SubPageSkeleton
