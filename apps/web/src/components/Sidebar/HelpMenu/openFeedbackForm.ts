import * as Sentry from '@sentry/react'

/** Opens the Sentry feedback dialog. Returns false when feedback isn't available (e.g. Sentry disabled in dev). */
export const openFeedbackForm = async (): Promise<boolean> => {
  const feedback = Sentry.getFeedback()
  if (!feedback) return false

  try {
    const form = await feedback.createForm()
    form.appendToDom()
    form.open()

    return true
  } catch {
    return false
  }
}
