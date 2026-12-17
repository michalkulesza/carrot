import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'

interface ProtectedRouteProps {
  children: React.ReactNode
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, loading, loadError, retryLoad } = useAuth()
  const location = useLocation()
  const { t } = useTranslation()

  if (loading) {
    return (
      <div
        role="status"
        aria-label={t('common.loading')}
        className="flex items-center justify-center min-h-screen"
      >
        <div className="w-8 h-8 border-2 border-action border-t-transparent rounded-full animate-spin motion-reduce:animate-none" />
      </div>
    )
  }

  if (loadError && !user) {
    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p className="text-foreground">{t('common.serverUnreachable')}</p>
        <button
          type="button"
          onClick={retryLoad}
          className="cursor-pointer rounded-lg bg-action px-4 py-2 text-sm font-medium text-white transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
        >
          {t('common.tryAgain')}
        </button>
      </div>
    )
  }

  if (!user) {
    const next = `${location.pathname}${location.search}${location.hash}`

    return (
      <Navigate
        to={`/login?${new URLSearchParams({ next }).toString()}`}
        replace
      />
    )
  }

  return <>{children}</>
}

export default ProtectedRoute
