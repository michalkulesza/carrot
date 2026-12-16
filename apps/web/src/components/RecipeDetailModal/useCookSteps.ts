import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { useAnnounce } from '../../hooks/useAnnounce'
import {
  chooseCookStartIndex,
  findCookStepIndex,
  type StepRequest,
} from './cookStart'
import { leavesArrowKeysAlone } from './cookKeys'

export interface CookStep {
  componentIndex: number
  stepIndex: number
  text: string
}

const sessionKey = (recipeId: string) => `cook-mode:${recipeId}`

/**
 * The steps of a recipe and which one cook mode is on: remembered per recipe, moved by the arrow
 * keys, jumped by a `?step=` request, and announced (step changes move no focus).
 */
export const useCookSteps = (
  recipe: RecipeOut,
  stepRequest: StepRequest | null,
  onStepHandled: (() => void) | undefined,
  cookRef: RefObject<HTMLElement | null>
) => {
  const { t } = useTranslation()
  const announce = useAnnounce()
  const steps = useMemo<CookStep[]>(
    () =>
      recipe.components.flatMap((component, componentIndex) =>
        component.steps.map((text, stepIndex) => ({
          componentIndex,
          stepIndex,
          text,
        }))
      ),
    [recipe]
  )
  const initial = useMemo(() => {
    try {
      return JSON.parse(
        localStorage.getItem(sessionKey(recipe.id)) ?? '{}'
      ) as { index?: number }
    } catch {
      return {}
    }
  }, [recipe.id])
  const [index, setIndex] = useState(() =>
    chooseCookStartIndex(steps, stepRequest, initial.index)
  )

  // Jump when a step is requested while cook mode is already open.
  useEffect(() => {
    if (!stepRequest) return
    const requested = findCookStepIndex(steps, stepRequest)
    if (requested >= 0) setIndex(requested)
    onStepHandled?.()
  }, [stepRequest, steps, onStepHandled])
  useEffect(() => {
    localStorage.setItem(sessionKey(recipe.id), JSON.stringify({ index }))
  }, [recipe.id, index])
  const announcedIndex = useRef(index)
  useEffect(() => {
    if (announcedIndex.current === index) return
    announcedIndex.current = index
    const text = steps[index]?.text ?? ''
    announce(
      `${t('cookMode.stepProgress', { current: index + 1, total: steps.length })}: ${text}`
    )
  }, [index, steps, announce, t])
  useEffect(() => {
    // Escape is handled by useDialogFocus, which also respects layers opened above cook mode.
    const keydown = (event: KeyboardEvent) => {
      if (leavesArrowKeysAlone(event, cookRef.current)) return
      if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1))
      if (event.key === 'ArrowRight')
        setIndex((value) => Math.min(steps.length - 1, value + 1))
    }
    window.addEventListener('keydown', keydown)

    return () => window.removeEventListener('keydown', keydown)
  }, [steps.length, cookRef])

  const go = (next: number) =>
    setIndex(Math.max(0, Math.min(steps.length - 1, next)))

  return { steps, index, step: steps[index], go }
}
