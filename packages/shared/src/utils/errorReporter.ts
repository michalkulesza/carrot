interface Breadcrumb {
  category: string
  level: 'warning'
  message: string
  data: { apiContext: string }
}

interface ErrorReporterDeps {
  captureException: (exception: Error, hint: { tags: { apiContext: string } }) => unknown
  addBreadcrumb: (breadcrumb: Breadcrumb) => void
  expectedNetworkPattern: RegExp
}

const toError = (error: unknown): Error => (error instanceof Error ? error : new Error(String(error)))

// Expected network drops become breadcrumbs, so they give context to a later real error without raising an issue.
export const createErrorReporter = ({ captureException, addBreadcrumb, expectedNetworkPattern }: ErrorReporterDeps) =>
  (error: unknown, context: string): void => {
    const exception = toError(error)
    const isExpectedNetworkError = expectedNetworkPattern.test(exception.name) || expectedNetworkPattern.test(exception.message)

    if (isExpectedNetworkError) {
      addBreadcrumb({ category: 'network', level: 'warning', message: exception.message, data: { apiContext: context } })
      return
    }

    captureException(exception, { tags: { apiContext: context } })
  }
