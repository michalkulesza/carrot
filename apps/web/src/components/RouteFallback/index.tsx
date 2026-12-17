import { useTranslation } from 'react-i18next'

interface RouteFallbackProps {
  /** Pages render inside <main>, so they fill its height; full-screen routes use the viewport. */
  className?: string
}

/** Suspense fallback for lazy routes; the same spinner as ProtectedRoute so loading never jumps. */
const RouteFallback = ({ className = 'min-h-screen' }: RouteFallbackProps) => {
  const { t } = useTranslation()

  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className={`flex items-center justify-center ${className}`}
    >
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-action border-t-transparent motion-reduce:animate-none" />
    </div>
  )
}

export default RouteFallback
