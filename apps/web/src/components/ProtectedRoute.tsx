import { Navigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/useAuth'

interface ProtectedRouteProps {
  children: React.ReactNode
}

const STILL_CONNECTING_AFTER_MS = 8000

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, loading, loadError, retryLoad } = useAuth()
  const location = useLocation()
  const { t } = useTranslation()
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setSlow(true), STILL_CONNECTING_AFTER_MS)

    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [loading])

  if (loading) {
    return (
      <div
        role="status"
        aria-label={t('common.loading')}
        className="flex min-h-screen flex-col items-center justify-center gap-4"
      >
        <div className="w-8 h-8 border-2 border-action border-t-transparent rounded-full animate-spin motion-reduce:animate-none" />
        {slow && (
          <p className="text-sm text-ink-secondary">
            {t('common.stillConnecting')}
          </p>
        )}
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
