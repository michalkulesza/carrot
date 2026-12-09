import { useEffect, useRef, useState } from 'react'
import { useApiClient } from '@carrot/shared/api/context'
import type {
  IngredientConversion,
  RecipeOut,
  StatedEquivalent,
  UnitPreviewResponse,
  UnitSystem,
} from '@carrot/shared/types'
import { parseIngredient, serializeIngredient, type StructuredIngredient } from '@carrot/shared/utils/ingredientUtils'
import { previewWithStatedEquivalent } from '@carrot/shared/utils/statedEquivalents'
import { getIngredientConversions, getVariantIngredients } from '@carrot/shared/utils/unitConversions'

// Wait this long after the last keystroke before asking the server (cheap, deterministic lookup).
const PREVIEW_DEBOUNCE_MS = 300
// Text must stay unchanged this long (measured from the last keystroke) before the AI lookup is allowed.
const RESOLVE_SETTLE_MS = 1000
const MAX_CACHED_PREVIEWS = 50

export interface DisplayVariant {
  line: string
  conversion: IngredientConversion | null
}

export type StoredVariants = ReadonlyMap<string, DisplayVariant | null>

export type UnitPreviewState =
  | { kind: 'hidden' }
  | { kind: 'converting' }
  | { kind: 'failed' }
  // The amount is not a valid quantity: the row stays visible with a muted "?" chip and nothing is requested.
  | { kind: 'invalid' }
  // `loading`: the variant is the last known value, shown while a newer request is in flight.
  | { kind: 'converted'; variant: DisplayVariant; loading: boolean }

const HIDDEN: UnitPreviewState = { kind: 'hidden' }
const CONVERTING: UnitPreviewState = { kind: 'converting' }
const FAILED: UnitPreviewState = { kind: 'failed' }
const INVALID: UnitPreviewState = { kind: 'invalid' }

export const toIngredientLine = (ingredient: StructuredIngredient) => serializeIngredient(ingredient).trim()

const storedLine = (raw: string | StructuredIngredient) =>
  toIngredientLine(typeof raw === 'string' ? parseIngredient(raw) : raw)

// What a reader sees for each stored line of a component, keyed by the original line text.
// The server matches lines by text on save, so an edited line that equals a stored line keeps that entry.
export const buildStoredVariants = (components: RecipeOut['components'], mode: UnitSystem): StoredVariants[] | null => {
  if (mode === 'original') return null

  return components.map((component) => {
    const variants = getVariantIngredients(component, mode)
    const conversions = getIngredientConversions(component, mode)
    const map = new Map<string, DisplayVariant | null>()

    ;(component.ingredients as Array<string | StructuredIngredient>).forEach((raw, index) => {
      const line = storedLine(raw)
      if (map.has(line)) return

      const variantLine = variants[index]
      map.set(line, variantLine ? { line: variantLine, conversion: conversions[index] ?? null } : null)
    })

    return map
  })
}

const visibleVariant = (variant: DisplayVariant | null | undefined, line: string): UnitPreviewState =>
  variant && variant.line.trim() !== line ? { kind: 'converted', variant, loading: false } : HIDDEN

const responseToState = (response: UnitPreviewResponse, mode: UnitSystem, line: string): UnitPreviewState => {
  switch (response.status) {
    case 'pending':
      return CONVERTING
    case 'failed':
      return FAILED
    case 'unchanged':
      return HIDDEN
    case 'converted':
      return visibleVariant(mode === 'imperial' ? response.imperial : response.metric, line)
  }
}

interface UseUnitPreviewParams {
  active: boolean
  line: string
  // The edited ingredient and its recipe-stated metric amount. With one, the metric preview is computed locally.
  ingredient?: StructuredIngredient
  statedEquivalent?: StatedEquivalent | null
  // The user changed the amount to something that is not a valid quantity.
  invalidQuantity?: boolean
  mode: UnitSystem
  sourceUrl: string | null
  // Set when the line equals a line the recipe already stored: its stored variant is used and nothing is requested.
  stored: StoredVariants | null
  // Identifies the edited ingredient; the "last value" kept while loading is reset when it changes.
  sessionKey?: string | null
}

const devLog = (...args: unknown[]) => {
  if (__DEV__) console.log('[unit-preview]', ...args)
}

interface PreviewSession {
  sessionKey: string | null
  variant: DisplayVariant | null
  visible: boolean
}

// State machine for the "Displays as" row. For a line that differs from every stored line:
//   hidden --(300 ms debounce, resolve: false)--> converted | hidden | converting | failed
//   any state --(amount invalid)--> invalid (muted "?" chip, no request)
//   converting --(text stable 1 s, resolve: true)--> converted | hidden | failed (stays converting if rate limited)
// While a new request is pending the row stays visible with the last converted value (`loading: true`), or as a
// "Converting" chip when there is no value yet; it hides only when a final result has nothing to show.
// Any text change aborts the in-flight request and restarts from the debounce; replies are keyed by their input,
// so a late reply for old text is never shown. Errors and offline hide the row.
export const useUnitPreview = ({
  active,
  line,
  ingredient,
  statedEquivalent = null,
  invalidQuantity = false,
  mode,
  sourceUrl,
  stored,
  sessionKey = null,
}: UseUnitPreviewParams): UnitPreviewState => {
  const api = useApiClient()
  const equivalentKey = statedEquivalent ? JSON.stringify(statedEquivalent) : ''
  const key = `${mode}\n${sourceUrl ?? ''}\n${line}\n${equivalentKey}`
  const [result, setResult] = useState<{ key: string; state: UnitPreviewState } | null>(null)
  const cacheRef = useRef(new Map<string, UnitPreviewState>())

  // A stored variant built from the recipe's own amount no longer applies once the user removed that amount.
  const storedVariant = stored?.get(line)
  const hasStored =
    (stored?.has(line) ?? false) && !(storedVariant?.conversion?.source === 'recipe' && !statedEquivalent)
  // The ratio is known, so the metric preview needs no request (imperial still asks the server).
  const computedLocally = statedEquivalent !== null && mode === 'metric'
  const needsRequest =
    active && mode !== 'original' && line !== '' && !hasStored && !computedLocally && !invalidQuantity
  const sessionRef = useRef<PreviewSession>({ sessionKey: null, variant: null, visible: false })

  useEffect(() => {
    if (!__DEV__) return
    devLog('line changed', { line, key, active, mode, hasStored, storedVariant: hasStored ? stored?.get(line) ?? null : undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- log only when the line/key changes
  }, [line, key])

  useEffect(() => {
    if (!needsRequest) return

    const cached = cacheRef.current.get(key)
    if (cached) {
      devLog('cache hit', { key, state: cached })
      setResult({ key, state: cached })

      return
    }

    const controller = new AbortController()
    const startedAt = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined

    const publish = (state: UnitPreviewState, final: boolean) => {
      if (controller.signal.aborted) return
      if (final) {
        const cache = cacheRef.current
        if (cache.size >= MAX_CACHED_PREVIEWS) cache.delete(cache.keys().next().value as string)
        cache.set(key, state)
      }
      setResult({ key, state })
    }

    const request = async (resolve: boolean) => {
      try {
        devLog('request', { line, resolve, sourceUrl })
        const response = await api.unitPreview(
          { line, source_url: sourceUrl, resolve, stated_equivalent: statedEquivalent },
          controller.signal,
        )
        devLog('reply', {
          forLine: line,
          aborted: controller.signal.aborted,
          status: response.status,
          metric: response.metric?.line ?? null,
          imperial: response.imperial?.line ?? null,
          fromCache: false,
        })
        if (controller.signal.aborted) return

        const state = responseToState(response, mode, line)
        if (state.kind !== 'converting') {
          publish(state, true)

          return
        }

        publish(state, false)
        if (resolve) return
        const wait = Math.max(0, RESOLVE_SETTLE_MS - (Date.now() - startedAt))
        timer = setTimeout(() => void request(true), wait)
      } catch (error) {
        devLog('request failed', { line, aborted: controller.signal.aborted, error })
        publish(HIDDEN, false)
      }
    }

    timer = setTimeout(() => void request(false), PREVIEW_DEBOUNCE_MS)

    return () => {
      controller.abort()
      if (timer) clearTimeout(timer)
    }
  }, [needsRequest, key, api, line, mode, sourceUrl, statedEquivalent])

  let settled: UnitPreviewState | null
  if (!active || mode === 'original' || line === '') settled = HIDDEN
  else if (invalidQuantity) settled = INVALID
  else if (computedLocally) {
    const local = ingredient ? previewWithStatedEquivalent(statedEquivalent, ingredient) : null
    settled = local ? visibleVariant(local, line) : HIDDEN
  } else if (hasStored) settled = visibleVariant(stored?.get(line), line)
  else settled = result?.key === key ? result.state : null

  const session = sessionRef.current
  if (!active || session.sessionKey !== sessionKey) {
    session.sessionKey = sessionKey
    session.variant = null
    session.visible = false
  }

  if (settled?.kind === 'converted') {
    session.variant = settled.variant
    session.visible = true

    return settled
  }
  if (settled?.kind === 'failed') {
    session.variant = null
    session.visible = true

    return settled
  }
  if (settled?.kind === 'invalid') {
    // Keep `visible` so the row doesn't pop when the amount becomes valid again.
    session.variant = null
    session.visible = true

    return settled
  }
  if (settled?.kind === 'hidden') {
    session.variant = null
    session.visible = false

    return settled
  }

  // Loading: no settled result for this line yet (debouncing, in flight, or still converting).
  if (session.variant) return { kind: 'converted', variant: session.variant, loading: true }
  if (settled?.kind === 'converting' || session.visible) {
    session.visible = true

    return CONVERTING
  }

  return HIDDEN
}
