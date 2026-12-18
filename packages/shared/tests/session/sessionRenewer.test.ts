import { describe, expect, it, vi } from 'vitest'
import { createSessionRenewer } from '../../src/utils/sessionRenewer'

const HOUR = 60 * 60 * 1000

const setup = (token: string | null = 't1') => {
  let current = token
  let time = 0
  const renewSession = vi.fn(async (): Promise<string | null> => null)
  const replaceToken = vi.fn(async (from: string, to: string) => {
    if (current !== from) return false
    current = to

    return true
  })
  const renewer = createSessionRenewer({
    getToken: () => current,
    renewSession,
    replaceToken,
    now: () => time,
  })

  return {
    renewer,
    renewSession,
    replaceToken,
    setToken: (t: string | null) => {
      current = t
    },
    advance: (ms: number) => {
      time += ms
    },
  }
}

describe('createSessionRenewer', () => {
  it('does nothing without a token', async () => {
    const t = setup(null)
    await t.renewer.renew()
    expect(t.renewSession).not.toHaveBeenCalled()
  })

  it('shares one request between parallel calls', async () => {
    const t = setup()
    await Promise.all([t.renewer.renew(), t.renewer.renew(), t.renewer.renew()])
    expect(t.renewSession).toHaveBeenCalledTimes(1)
  })

  it('skips rapid foregrounding after a successful check', async () => {
    const t = setup()
    await t.renewer.renew()
    t.advance(HOUR)
    await t.renewer.renew()
    expect(t.renewSession).toHaveBeenCalledTimes(1)
    t.advance(12 * HOUR)
    await t.renewer.renew()
    expect(t.renewSession).toHaveBeenCalledTimes(2)
  })

  it('replaces the token and counts the new token as checked', async () => {
    const t = setup()
    t.renewSession.mockResolvedValueOnce('t2')
    await t.renewer.renew()
    expect(t.replaceToken).toHaveBeenCalledWith('t1', 't2')
    await t.renewer.renew()
    expect(t.renewSession).toHaveBeenCalledTimes(1)
  })

  it('swallows failures and retries on the next call', async () => {
    const t = setup()
    t.renewSession.mockRejectedValueOnce(new Error('offline'))
    await expect(t.renewer.renew()).resolves.toBeUndefined()
    await t.renewer.renew()
    expect(t.renewSession).toHaveBeenCalledTimes(2)
  })

  it('treats a failed persist as a failed check', async () => {
    const t = setup()
    t.renewSession.mockResolvedValueOnce('t2')
    t.replaceToken.mockRejectedValueOnce(new Error('write failed'))
    await expect(t.renewer.renew()).resolves.toBeUndefined()
    await t.renewer.renew()
    expect(t.renewSession).toHaveBeenCalledTimes(2)
  })

  it('does not bring a session back after logout during renewal', async () => {
    const t = setup()
    t.renewSession.mockImplementationOnce(async () => {
      t.setToken(null)

      return 't2'
    })
    await t.renewer.renew()
    expect(t.replaceToken).toHaveBeenCalledWith('t1', 't2')
    expect(await t.replaceToken.mock.results[0].value).toBe(false)
  })

  it('checks again for a different token (new sign-in)', async () => {
    const t = setup()
    await t.renewer.renew()
    t.setToken('other')
    await t.renewer.renew()
    expect(t.renewSession).toHaveBeenCalledTimes(2)
  })
})
