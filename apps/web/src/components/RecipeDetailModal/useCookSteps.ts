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
import { safeGetJSON, safeRemove, safeSetJSON } from '../../utils/safeStorage'

export interface CookStep {
  componentIndex: number
  stepIndex: number
  text: string
}

const KEY_PREFIX = 'cook-mode:'
const sessionKey = (recipeId: string) => `${KEY_PREFIX}${recipeId}`
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const MAX_KEYS = 20

interface StoredProgress {
  index: number
  savedAt?: number
}

const isStoredProgress = (value: unknown): value is StoredProgress =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { index?: unknown }).index === 'number' &&
  Number.isFinite((value as { index: number }).index)

// Drops progress older than 30 days and keeps only the newest MAX_KEYS recipes.
const pruneProgress = () => {
  try {
    const entries: { key: string; savedAt: number }[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(KEY_PREFIX)) continue
      const stored = safeGetJSON(key, isStoredProgress)
      entries.push({ key, savedAt: stored?.savedAt ?? 0 })
    }
    const now = Date.now()
    entries
      .sort((a, b) => b.savedAt - a.savedAt)
      .forEach(({ key, savedAt }, i) => {
        if (i >= MAX_KEYS || now - savedAt > MAX_AGE_MS) safeRemove(key)
      })
  } catch {
    // Storage unavailable: nothing to prune.
  }
}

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
  const initial = useMemo((): { index?: number } => {
    const stored = safeGetJSON(sessionKey(recipe.id), isStoredProgress)

    return stored ? { index: stored.index } : {}
  }, [recipe.id])
  const [index, setIndex] = useState(() =>
    chooseCookStartIndex(steps, stepRequest, initial.index)
  )

  // Jump when a step is requested while cook mode is already open.
  useEffect(() => {
    if (!stepRequest) return
    const requested = findCookStepIndex(steps, stepRequest)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consumes a one-shot parent request, acknowledged via onStepHandled
    if (requested >= 0) setIndex(requested)
    onStepHandled?.()
  }, [stepRequest, steps, onStepHandled])
  useEffect(() => {
    // Storage unavailable (private mode / quota): progress just isn't kept.
    safeSetJSON(sessionKey(recipe.id), { index, savedAt: Date.now() })
  }, [recipe.id, index])
  useEffect(() => {
    pruneProgress()
  }, [])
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
