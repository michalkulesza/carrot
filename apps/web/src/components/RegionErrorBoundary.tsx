import { useCallback, type ReactNode } from 'react'
import * as Sentry from '@sentry/react'
import RegionErrorFallback from './RegionErrorFallback'

type Region = 'sidebar' | 'recipePreview' | 'sortFilter' | 'home'

interface RegionErrorBoundaryProps {
  region: Region
  fallbackClassName?: string
  children: ReactNode
}

const RegionErrorBoundary = ({
  region,
  fallbackClassName,
  children,
}: RegionErrorBoundaryProps) => {
  const handleBeforeCapture = useCallback(
    (scope: Sentry.Scope) => {
      scope.setTag('region', region)
    },
    [region]
  )

  const renderFallback = useCallback(
    ({ resetError }: { resetError: () => void }) => (
      <RegionErrorFallback className={fallbackClassName} onRetry={resetError} />
    ),
    [fallbackClassName]
  )

  return (
    <Sentry.ErrorBoundary
      beforeCapture={handleBeforeCapture}
      fallback={renderFallback}
    >
      {children}
    </Sentry.ErrorBoundary>
  )
}

export default RegionErrorBoundary
