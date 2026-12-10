export interface CookStepPosition {
  componentIndex: number
  stepIndex: number
}

// A step the user asked to jump to (e.g. from a sidebar timer). The nonce makes
// repeated requests for the same step distinct so they can be consumed once.
export interface StepRequest extends CookStepPosition {
  nonce: number
}

// Index of the requested step in cook mode's flattened step list, or -1.
export const findCookStepIndex = (
  steps: readonly CookStepPosition[],
  requested: CookStepPosition | null | undefined
) =>
  requested
    ? steps.findIndex(
        (step) =>
          step.componentIndex === requested.componentIndex &&
          step.stepIndex === requested.stepIndex
      )
    : -1

// Where cook mode starts: the requested step, else the saved position, clamped.
export const chooseCookStartIndex = (
  steps: readonly CookStepPosition[],
  requested: CookStepPosition | null | undefined,
  savedIndex: number | undefined
) => {
  const requestedIndex = findCookStepIndex(steps, requested)
  if (requestedIndex >= 0) return requestedIndex

  return Math.min(savedIndex ?? 0, Math.max(0, steps.length - 1))
}

// True when a ?step= value on a navigation (identified by its location key) has
// not been turned into a request yet. Keeps the URL-to-request conversion
// one-shot per navigation even if the URL strip has not landed on re-render.
export const isNewStepNavigation = (
  consumed: string | null,
  locationKey: string,
  rawStep: string | null
) => Boolean(rawStep) && consumed !== `${locationKey}|${rawStep}`

export const stepNavigationToken = (locationKey: string, rawStep: string) =>
  `${locationKey}|${rawStep}`
