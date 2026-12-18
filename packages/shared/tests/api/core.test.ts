import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApiCore } from '../../src/api/core'
import { createMealPlanApi } from '../../src/api/mealPlan'
import { createRecipesApi } from '../../src/api/recipes'
import { ApiError, NetworkError, PartialBulkError, TimeoutError } from '../../src/api/errors'
import type { LiveEvents } from '../../src/api/live'

const liveEvents = {} as LiveEvents
const makeCore = (reportError = vi.fn()) =>
  createApiCore({ baseUrl: '', getAuthHeaders: () => ({}), reportError })
const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('throwOnError usage', () => {
  it('surfaces the status of a failed list call as an ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(503)))
    const { listMealPlan } = createMealPlanApi(makeCore(), liveEvents)
    const err = await listMealPlan('2026-01').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(503)
    expect((err as ApiError).message).toBe('Failed to load meal plan')
  })
})

describe('unauthorized responses', () => {
  it('signs out only when the 401 answers the current session', async () => {
    let token = 'previous'
    const onUnauthorized = vi.fn()
    const core = createApiCore({
      baseUrl: '',
      getAuthHeaders: () => ({ Authorization: `Bearer ${token}` }),
      onUnauthorized,
    })
    vi.stubGlobal('fetch', vi.fn(async () => json(401)))

    const late = core.apiFetch('/api/households')
    token = 'current'
    await late
    expect(onUnauthorized).not.toHaveBeenCalled()

    await core.apiFetch('/api/households')
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })
})

describe('rawFetch', () => {
  it('aborts at once when the caller signal is already aborted', async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.signal?.aborted).toBe(true)
      throw new DOMException('aborted', 'AbortError')
    })
    vi.stubGlobal('fetch', fetchMock)
    const reportError = vi.fn()
    const core = makeCore(reportError)
    const caller = new AbortController()
    caller.abort()
    await expect(core.apiFetch('/x', { signal: caller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(reportError).not.toHaveBeenCalled()
  })

  it('throws a TimeoutError (not a NetworkError) when the time budget runs out', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })))
    const reportError = vi.fn()
    const core = makeCore(reportError)
    const pending = core.apiFetch('/x', { timeoutMs: 1000 }).catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(1001)
    const err = await pending
    expect(err).toBeInstanceOf(TimeoutError)
    expect(reportError).toHaveBeenCalledWith(err, '/x')
  })

  it('throws a NetworkError when the connection fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    await expect(makeCore().apiFetch('/x')).rejects.toBeInstanceOf(NetworkError)
  })
})

describe('bulk recipe chunking', () => {
  const ids = Array.from({ length: 1201 }, (_, i) => `id-${i}`)

  it('sends at most 500 ids per request, sequentially', async () => {
    const sizes: number[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      sizes.push((JSON.parse(init.body as string) as { recipe_ids: string[] }).recipe_ids.length)
      return new Response(null, { status: 204 })
    }))
    await createRecipesApi(makeCore(), liveEvents).deleteRecipes(ids)
    expect(sizes).toEqual([500, 500, 201])
  })

  it('reports how many ids succeeded when a later chunk fails', async () => {
    let calls = 0
    vi.stubGlobal('fetch', vi.fn(async () => (++calls === 2 ? json(500) : new Response(null, { status: 204 }))))
    const err = await createRecipesApi(makeCore(), liveEvents).deleteRecipes(ids).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(PartialBulkError)
    expect(err).toMatchObject({ succeeded: 500, total: 1201, status: 500 })
    expect(calls).toBe(2)
  })

  it('rethrows the plain error when the first chunk fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(403)))
    const err = await createRecipesApi(makeCore(), liveEvents).deleteRecipes(ids).catch((e: unknown) => e)
    expect(err).not.toBeInstanceOf(PartialBulkError)
    expect((err as ApiError).status).toBe(403)
  })
})
