import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'react-feather'
import { useRouteNavigation } from '../../routing/RouteNavigationContext'
import { CARD, FOCUS_RING, HOVER_TRANSITION } from './styles'

/** Shown instead of Ideas when the library has no recipes yet. */
const EmptyLibraryCard = () => {
  const { t } = useTranslation()
  const headingId = useId()
  const { openAddRecipe } = useRouteNavigation()

  return (
    <section
      aria-labelledby={headingId}
      className={`flex flex-wrap items-center gap-4 p-5 ${CARD}`}
    >
      <div className="min-w-0 flex-1">
        <h2 id={headingId} className="text-subtitle font-bold text-ink">
          {t('webHome.emptyLibrary.title')}
        </h2>
        <p className="mt-0.5 text-meta text-ink-secondary">
          {t('webHome.emptyLibrary.body')}
        </p>
      </div>
      <button
        type="button"
        onClick={() => openAddRecipe()}
        className={`inline-flex h-11.5 items-center gap-2 rounded-control bg-action px-5 text-body font-bold text-action-foreground hover:bg-action-hover ${HOVER_TRANSITION} ${FOCUS_RING}`}
      >
        <Plus size={16} aria-hidden="true" />
        {t('common.add')}
      </button>
    </section>
  )
}

export default EmptyLibraryCard
