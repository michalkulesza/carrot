import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStreamSubscriber } from '../src/api/live'

const encoder = new TextEncoder()

const streamResponse = (frames: string[], status = 200) => {
  let i = 0
  const body = {
    getReader: () => ({
      read: async () => (i < frames.length ? { done: false, value: encoder.encode(frames[i++]) } : { done: true, value: undefined }),
    }),
  }
  return { status, ok: status >= 200 && status < 300, body } as unknown as Response
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

describe('subscribeStream', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const setup = (responses: Response[]) => {
    const fetchMock = vi.fn(async () => responses.shift() ?? streamResponse([]))
    const reportError = vi.fn()
    const subscribe = createStreamSubscriber({ apiStreamFetch: fetchMock as never, reportError })
    return { fetchMock, reportError, subscribe }
  }

  it('skips malformed and null frames but reports handler errors', async () => {
    const { reportError, subscribe } = setup([
      streamResponse(['data: {oops\n\n', 'data: null\n\n', 'data: {"channel":"recipes"}\n\n', 'data: {"channel":"mealPlan"}\n\n']),
    ])
    const seen: unknown[] = []
    const stop = subscribe({
      path: '/x',
      context: 'ctx',
      onEvent: (e: unknown) => {
        seen.push(e)
        if ((e as { channel: string }).channel === 'recipes') throw new Error('listener bug')
      },
    })
    await flush()
    expect(seen).toEqual([{ channel: 'recipes' }, { channel: 'mealPlan' }])
    expect(reportError).toHaveBeenCalledTimes(1)
    expect(reportError.mock.calls[0]![1]).toBe('ctx:handler')
    stop()
  })

  it('keeps backing off until a valid frame arrives, then resets', async () => {
    const { fetchMock, subscribe } = setup([
      streamResponse([]),
      streamResponse([]),
      streamResponse([': heartbeat\n\n']),
      streamResponse([]),
    ])
    const stop = subscribe({ path: '/x', context: 'c', onEvent: () => {} })
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1_999)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(3) // got a heartbeat -> attempt reset
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fetchMock).toHaveBeenCalledTimes(4)
    stop()
  })

  it('fires onResubscribe on the first frame after a reconnect', async () => {
    const { subscribe } = setup([streamResponse([]), streamResponse([': heartbeat\n\n'])])
    const onResubscribe = vi.fn()
    const stop = subscribe({ path: '/x', context: 'c', onEvent: () => {}, onResubscribe })
    await flush()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(onResubscribe).toHaveBeenCalledTimes(1)
    stop()
  })

  it('stops retrying on 403/404 and signals termination', async () => {
    for (const status of [403, 404]) {
      const { fetchMock, subscribe } = setup([streamResponse([], status)])
      const onTerminated = vi.fn()
      const stop = subscribe({ path: '/x', context: 'c', onEvent: () => {}, onTerminated })
      await flush()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(onTerminated).toHaveBeenCalledTimes(1)
      stop()
    }
  })

  it('keeps retrying on 409', async () => {
    const { fetchMock, subscribe } = setup([streamResponse([], 409), streamResponse([], 409)])
    const stop = subscribe({ path: '/x', context: 'c', onEvent: () => {} })
    await flush()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    stop()
  })

  it('reconnects immediately on the online event', async () => {
    const listeners = new Map<string, () => void>()
    vi.stubGlobal('window', {
      addEventListener: (n: string, f: () => void) => listeners.set(n, f),
      removeEventListener: (n: string) => listeners.delete(n),
    })
    try {
      const { fetchMock, subscribe } = setup([streamResponse([]), streamResponse([])])
      const stop = subscribe({ path: '/x', context: 'c', onEvent: () => {} })
      await flush()
      expect(fetchMock).toHaveBeenCalledTimes(1)
      listeners.get('online')!()
      expect(fetchMock).toHaveBeenCalledTimes(2)
      stop()
      expect(listeners.size).toBe(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
