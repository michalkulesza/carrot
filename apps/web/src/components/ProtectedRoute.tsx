import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'

interface ProtectedRouteProps {
  children: React.ReactNode
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, loading } = useAuth()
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
