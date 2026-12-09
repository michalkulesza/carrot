import { useEffect, useRef, useState } from 'react'
import { useApiClient } from '@carrot/shared/api/context'
import type { IngredientConversion, RecipeOut, UnitPreviewResponse, UnitSystem } from '@carrot/shared/types'
import { parseIngredient, serializeIngredient, type StructuredIngredient } from '@carrot/shared/utils/ingredientUtils'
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
  | { kind: 'converted'; variant: DisplayVariant }

const HIDDEN: UnitPreviewState = { kind: 'hidden' }
const CONVERTING: UnitPreviewState = { kind: 'converting' }
const FAILED: UnitPreviewState = { kind: 'failed' }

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
  variant && variant.line.trim() !== line ? { kind: 'converted', variant } : HIDDEN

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
  mode: UnitSystem
  sourceUrl: string | null
  // Set when the line equals a line the recipe already stored: its stored variant is used and nothing is requested.
  stored: StoredVariants | null
}

// State machine for the "Displays as" row. For a line that differs from every stored line:
//   hidden --(300 ms debounce, resolve: false)--> converted | hidden | converting | failed
//   converting --(text stable 1 s, resolve: true)--> converted | hidden | failed (stays converting if rate limited)
// Any text change aborts the in-flight request and restarts from the debounce; replies are keyed by their input,
// so a late reply for old text is never shown. Errors and offline hide the row.
export const useUnitPreview = ({ active, line, mode, sourceUrl, stored }: UseUnitPreviewParams): UnitPreviewState => {
  const api = useApiClient()
  const key = `${mode}\n${sourceUrl ?? ''}\n${line}`
  const [result, setResult] = useState<{ key: string; state: UnitPreviewState } | null>(null)
  const cacheRef = useRef(new Map<string, UnitPreviewState>())

  const hasStored = stored?.has(line) ?? false
  const needsRequest = active && mode !== 'original' && line !== '' && !hasStored

  useEffect(() => {
    if (!needsRequest) return

    const cached = cacheRef.current.get(key)
    if (cached) {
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
        const response = await api.unitPreview({ line, source_url: sourceUrl, resolve }, controller.signal)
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
      } catch {
        publish(HIDDEN, false)
      }
    }

    timer = setTimeout(() => void request(false), PREVIEW_DEBOUNCE_MS)

    return () => {
      controller.abort()
      if (timer) clearTimeout(timer)
    }
  }, [needsRequest, key, api, line, mode, sourceUrl])

  if (!active || mode === 'original' || line === '') return HIDDEN
  if (hasStored) return visibleVariant(stored?.get(line), line)

  return result?.key === key ? result.state : HIDDEN
}
