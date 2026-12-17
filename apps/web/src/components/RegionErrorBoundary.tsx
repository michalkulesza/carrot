import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import * as Sentry from '@sentry/react'
import RegionErrorFallback from './RegionErrorFallback'

type Region =
  | 'sidebar'
  | 'recipePreview'
  | 'sortFilter'
  | 'home'
  | 'page'
  | 'overlay'

interface RegionErrorBoundaryProps {
  region: Region
  fallbackClassName?: string
  /** Offer "Back to recipes" next to Retry. */
  showBackLink?: boolean
  /** The error clears when any of these change (e.g. pathname, recipe id). */
  resetKeys?: readonly unknown[]
  children: ReactNode
}

interface ResettingFallbackProps {
  resetKeys: readonly unknown[]
  resetError: () => void
  className?: string
  showBackLink: boolean
}

const keysChanged = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length !== b.length || a.some((key, index) => !Object.is(key, b[index]))

const ResettingFallback = ({
  resetKeys,
  resetError,
  className,
  showBackLink,
}: ResettingFallbackProps) => {
  const initialKeys = useRef(resetKeys)
  useEffect(() => {
    if (keysChanged(initialKeys.current, resetKeys)) resetError()
  }, [resetKeys, resetError])

  return (
    <RegionErrorFallback
      className={className}
      onRetry={resetError}
      showBackLink={showBackLink}
    />
  )
}

const NO_KEYS: readonly unknown[] = []

const RegionErrorBoundary = ({
  region,
  fallbackClassName,
  showBackLink = false,
  resetKeys = NO_KEYS,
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
      <ResettingFallback
        resetKeys={resetKeys}
        resetError={resetError}
        className={fallbackClassName}
        showBackLink={showBackLink}
      />
    ),
    [fallbackClassName, resetKeys, showBackLink]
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
