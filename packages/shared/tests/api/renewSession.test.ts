import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApiCore } from '../../src/api/core'
import { createAuthApi } from '../../src/api/auth'
import { NetworkError } from '../../src/api/errors'

afterEach(() => vi.unstubAllGlobals())

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const setup = (fetchImpl: () => Promise<Response>) => {
  vi.stubGlobal('fetch', vi.fn(fetchImpl))
  const onUnauthorized = vi.fn()
  const core = createApiCore({ baseUrl: '', getAuthHeaders: () => ({ Authorization: 'Bearer x' }), onUnauthorized })

  return { api: createAuthApi(core), onUnauthorized }
}

describe('renewSession', () => {
  it('returns the new token', async () => {
    const { api } = setup(async () => json(200, { access_token: 'new', token_type: 'bearer' }))
    expect(await api.renewSession()).toBe('new')
  })

  it('returns null while the token is too fresh', async () => {
    const { api } = setup(async () => json(200, { access_token: null, token_type: 'bearer' }))
    expect(await api.renewSession()).toBeNull()
  })

  it('reports a 401 to onUnauthorized', async () => {
    const { api, onUnauthorized } = setup(async () => json(401))
    await expect(api.renewSession()).rejects.toThrow()
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('does not sign out on a 500', async () => {
    const { api, onUnauthorized } = setup(async () => json(500))
    await expect(api.renewSession()).rejects.toThrow()
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('does not sign out on a network error', async () => {
    const { api, onUnauthorized } = setup(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(api.renewSession()).rejects.toBeInstanceOf(NetworkError)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})
