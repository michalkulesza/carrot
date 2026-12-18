import { describe, expect, it, vi } from 'vitest'
import { createSessionRestorer } from '../../src/utils/sessionRestorer'

interface User {
  id: string
}

const setup = (options: { cached?: User | null; inMemory?: string } = {}) => {
  let memory: string | null = options.inMemory ?? null
  const timers: Array<{ run: () => void; delay: number; cancelled: boolean }> = []
  const readToken = vi.fn<() => Promise<string | null>>(async () => 'tok')
  const loadUser = vi.fn<() => Promise<User | null>>(async () => ({ id: 'u1' }))
  const onUser = vi.fn()
  const onSignedOut = vi.fn()
  const onNoToken = vi.fn()
  const onSettled = vi.fn()
  const restorer = createSessionRestorer<User>({
    readToken,
    getToken: () => memory,
    setToken: (t) => {
      memory = t
    },
    loadUser,
    readCachedUser: async () => options.cached ?? null,
    onUser,
    onSignedOut,
    onNoToken,
    onSettled,
    schedule: (run, delay) => {
      const timer = { run, delay, cancelled: false }
      timers.push(timer)

      return () => {
        timer.cancelled = true
      }
    },
  })
  const fireTimer = async () => {
    const timer = timers.filter((t) => !t.cancelled).at(-1)
    if (!timer) throw new Error('no timer')
    timer.cancelled = true
    timer.run()
    await Promise.resolve()
  }

  return {
    restorer, readToken, loadUser, onUser, onSignedOut, onNoToken, onSettled, timers, fireTimer,
    memory: () => memory,
    setMemory: (t: string | null) => {
      memory = t
    },
  }
}

describe('createSessionRestorer', () => {
  it('reports no token as a normal signed-out state', async () => {
    const t = setup()
    t.readToken.mockResolvedValueOnce(null)
    await t.restorer.start()
    expect(t.onNoToken).toHaveBeenCalled()
    expect(t.onSettled).toHaveBeenCalledWith('no_token')
    expect(t.timers).toHaveLength(0)
  })

  it('signs in with the server user', async () => {
    const t = setup()
    await t.restorer.start()
    expect(t.memory()).toBe('tok')
    expect(t.onUser).toHaveBeenCalledWith({ id: 'u1' }, false)
    expect(t.onSettled).toHaveBeenCalledWith('signed_in')
  })

  it('signs out on a real 401', async () => {
    const t = setup()
    t.loadUser.mockResolvedValueOnce(null)
    await t.restorer.start()
    expect(t.onSignedOut).toHaveBeenCalled()
    expect(t.onUser).not.toHaveBeenCalled()
    expect(t.timers).toHaveLength(0)
  })

  it.each(['network', '5xx'])('keeps the token on %s failure and retries', async () => {
    const t = setup()
    t.loadUser.mockRejectedValueOnce(new Error('boom'))
    await t.restorer.start()
    expect(t.onSignedOut).not.toHaveBeenCalled()
    expect(t.memory()).toBe('tok')
    expect(t.onSettled).toHaveBeenCalledWith('load_failed')
    expect(t.timers[0].delay).toBe(2000)
  })

  it('shows the cached user while the server is unreachable, then updates', async () => {
    const t = setup({ cached: { id: 'cached' } })
    t.loadUser.mockRejectedValueOnce(new Error('offline'))
    await t.restorer.start()
    expect(t.onUser).toHaveBeenCalledWith({ id: 'cached' }, true)
    expect(t.onSettled).toHaveBeenCalledWith('cached_user')
    await t.restorer.retryNow()
    expect(t.onUser).toHaveBeenLastCalledWith({ id: 'u1' }, false)
  })

  it('backs off 2s, 5s, 15s, 30s, then every 60s', async () => {
    const t = setup()
    t.loadUser.mockRejectedValue(new Error('down'))
    await t.restorer.start()
    for (let i = 0; i < 6; i += 1) {
      await t.fireTimer()
      await t.restorer.retryNow()
    }
    expect(t.timers.map((x) => x.delay).slice(0, 7)).toEqual([2000, 5000, 15000, 30000, 60000, 60000, 60000])
  })

  it('treats a locked keychain as not signed out and retries', async () => {
    const t = setup()
    t.readToken.mockRejectedValueOnce(new Error('locked'))
    await t.restorer.start()
    expect(t.onSettled).toHaveBeenCalledWith('keychain_unavailable')
    expect(t.onSignedOut).not.toHaveBeenCalled()
    expect(t.onNoToken).not.toHaveBeenCalled()
    await t.restorer.retryNow()
    expect(t.onUser).toHaveBeenCalledWith({ id: 'u1' }, false)
  })

  it('retryNow runs one attempt at a time', async () => {
    const t = setup()
    await Promise.all([t.restorer.start(), t.restorer.retryNow(), t.restorer.retryNow()])
    expect(t.loadUser).toHaveBeenCalledTimes(1)
  })

  it('stops retrying after success', async () => {
    const t = setup()
    await t.restorer.start()
    await t.restorer.retryNow()
    expect(t.loadUser).toHaveBeenCalledTimes(1)
  })

  it('stop cancels the pending retry', async () => {
    const t = setup()
    t.loadUser.mockRejectedValue(new Error('down'))
    await t.restorer.start()
    t.restorer.stop()
    expect(t.timers[0].cancelled).toBe(true)
    await t.restorer.retryNow()
    expect(t.loadUser).toHaveBeenCalledTimes(1)
  })

  it('ignores a late result when the user signed in as someone else meanwhile', async () => {
    const t = setup()
    let release!: (u: User) => void
    t.loadUser.mockImplementationOnce(() => new Promise<User>((r) => { release = r }))
    const starting = t.restorer.start()
    await Promise.resolve()
    await Promise.resolve()
    t.setMemory('other')
    release({ id: 'old-user' })
    await starting
    expect(t.onUser).not.toHaveBeenCalled()
    expect(t.onSettled).toHaveBeenCalledWith('superseded')
  })

  it('stops retrying when the user signs in during the backoff', async () => {
    const t = setup()
    t.loadUser.mockRejectedValueOnce(new Error('down'))
    await t.restorer.start()
    t.setMemory('other')
    await t.restorer.retryNow()
    expect(t.loadUser).toHaveBeenCalledTimes(1)
    expect(t.onUser).not.toHaveBeenCalled()
  })

  it('still signs out when the 401 handler already cleared the in-memory token', async () => {
    const t = setup()
    t.loadUser.mockImplementationOnce(async () => {
      t.setMemory(null)

      return null
    })
    await t.restorer.start()
    expect(t.onSignedOut).toHaveBeenCalled()
  })

  it('waits for the pending sign-up to be restored before settling', async () => {
    const t = setup()
    let release = () => {}
    t.readToken.mockResolvedValueOnce(null)
    t.onNoToken.mockReturnValueOnce(new Promise<void>((resolve) => { release = resolve }))
    const started = t.restorer.start()
    await vi.waitFor(() => expect(t.onNoToken).toHaveBeenCalled())
    expect(t.onSettled).not.toHaveBeenCalled()
    release()
    await started
    expect(t.onSettled).toHaveBeenCalledWith('no_token')
  })

  it('restores the user of a token already in memory after a remount', async () => {
    const t = setup({ inMemory: 'live' })
    await t.restorer.start()
    expect(t.readToken).not.toHaveBeenCalled()
    expect(t.onUser).toHaveBeenCalledWith({ id: 'u1' }, false)
  })

  it('shows the cached user only once across failed retries', async () => {
    const t = setup({ cached: { id: 'u1' } })
    t.loadUser.mockRejectedValue(new Error('offline'))
    await t.restorer.start()
    await t.restorer.retryNow()
    expect(t.onUser).toHaveBeenCalledTimes(1)
    expect(t.onSettled).toHaveBeenLastCalledWith('cached_user')
  })
})
