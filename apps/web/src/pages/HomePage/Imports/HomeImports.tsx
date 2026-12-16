import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import ImportAttentionModals from '../../../components/Sidebar/ActivityCards/ImportAttentionModals'
import type { ImportActions } from '../../../components/Sidebar/ActivityCards/ImportsCard'
import { useImportBatch } from '../../../components/Sidebar/ActivityCards/useImportBatch'
import { useImportJobActions } from '../../../components/Sidebar/ActivityCards/useImportJobActions'
import SectionHeader from '../SectionHeader'
import { recentImports } from '../helpers'
import ImportCard from './ImportCard'

interface HomeImportsProps {
  imports: ImportActions
}

/** The latest import jobs as a row of cards; renders nothing when there are none. */
const HomeImports = ({ imports }: HomeImportsProps) => {
  const { t } = useTranslation()
  const headingId = useId()
  const { jobs, ...handlers } = imports
  const actions = useImportJobActions(handlers)
  const { total, done } = useImportBatch(jobs)

  if (jobs.length === 0) return null

  const summary = t('activity.importsProgress', { done, total })

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <SectionHeader
        id={headingId}
        title={t('activity.imports')}
        aside={
          <p role="status" className="shrink-0 text-meta text-ink-secondary">
            {summary}
          </p>
        }
      />
      <ul className="grid grid-cols-1 gap-3 tablet:grid-cols-2 xl:grid-cols-3">
        {recentImports(jobs).map((job) => (
          <ImportCard
            key={job.id}
            job={job}
            actionPending={actions.actionJobId === job.id}
            onOpenAttention={actions.setAttentionJob}
            onRetry={actions.handleRetry}
            onDismiss={actions.handleDismiss}
            onCancel={actions.handleCancel}
            onFinishManually={handlers.onContinueManually}
          />
        ))}
      </ul>
      <ImportAttentionModals actions={actions} />
    </section>
  )
}

export default HomeImports
