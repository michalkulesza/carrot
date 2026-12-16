import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { SOURCE_STYLES, type ImportMode } from './importSources'

interface ImportLoadingStateProps {
  mode: ImportMode
}

const ImportLoadingState = ({ mode }: ImportLoadingStateProps) => {
  const { t } = useTranslation()
  const style = SOURCE_STYLES[mode]
  const ref = useRef<HTMLDivElement>(null)

  // The control that started the import unmounted with the form: keep focus (and the spoken
  // status) inside the dialog.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      className="flex min-h-50 flex-col items-center justify-center gap-3.5 rounded-popup p-5.5 text-center focus:outline-none sm:min-h-0"
      style={{ background: style.tile }}
    >
      <div
        aria-hidden="true"
        className="h-11 w-11 animate-spin rounded-full border-4 border-surface-raised/80 motion-reduce:animate-none"
        style={{ borderTopColor: style.title }}
      />
      <span
        className="text-title font-extrabold"
        style={{ color: style.title }}
      >
        {t('importJobs.running')}
      </span>
    </div>
  )
}

export default ImportLoadingState
