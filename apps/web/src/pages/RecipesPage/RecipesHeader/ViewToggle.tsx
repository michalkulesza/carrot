import { Grid, List } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipesView } from '../useRecipeBrowseState'

interface ViewToggleProps {
  view: RecipesView
  onChange: (view: RecipesView) => void
}

const BASE_CLASS =
  'flex h-8 w-9 items-center justify-center rounded-[10px] cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'
const ACTIVE_CLASS = 'bg-surface-raised text-ink shadow-segment'
const IDLE_CLASS = 'text-ink-secondary hover:bg-control-hover hover:text-ink'

const ViewToggle = ({ view, onChange }: ViewToggleProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-[13px] bg-control p-1">
      <button
        type="button"
        aria-label={t('browse.viewList')}
        aria-pressed={view === 'list'}
        onClick={() => onChange('list')}
        className={`${BASE_CLASS} ${view === 'list' ? ACTIVE_CLASS : IDLE_CLASS}`}
      >
        <List size={16} aria-hidden={true} />
      </button>
      <button
        type="button"
        aria-label={t('browse.viewGrid')}
        aria-pressed={view === 'grid'}
        onClick={() => onChange('grid')}
        className={`${BASE_CLASS} ${view === 'grid' ? ACTIVE_CLASS : IDLE_CLASS}`}
      >
        <Grid size={16} aria-hidden={true} />
      </button>
    </div>
  )
}

export default ViewToggle
