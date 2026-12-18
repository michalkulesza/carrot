import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApiCore } from '../../src/api/core'
import { createAuthApi } from '../../src/api/auth'
import { createAccountApi } from '../../src/api/account'
import { ApiError } from '../../src/api/errors'

afterEach(() => vi.unstubAllGlobals())

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const SECRET = 'secret-pending-token'

const setup = (response: () => Promise<Response>) => {
  const fetchMock = vi.fn(response)
  vi.stubGlobal('fetch', fetchMock)
  const reportError = vi.fn()
  const core = createApiCore({ baseUrl: '', getAuthHeaders: () => ({}), reportError })

  return { auth: createAuthApi(core), account: createAccountApi(core), fetchMock, reportError }
}

const payload = { identity_token: 'id', nonce: 'n', confirm_new_account: true }

describe('appleLogin', () => {
  it('sends confirm_new_account', async () => {
    const { auth, fetchMock } = setup(async () => json(200, { access_token: 'a', token_type: 'bearer' }))
    await auth.appleLogin(payload)
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(JSON.parse(init.body as string).confirm_new_account).toBe(true)
  })

  it('maps a signed-in response', async () => {
    const { auth } = setup(async () =>
      json(200, { status: 'signed_in', access_token: 'a', token_type: 'bearer', is_new_user: true }))
    expect(await auth.appleLogin(payload)).toEqual({
      status: 'signed_in', access_token: 'a', token_type: 'bearer', is_new_user: true,
    })
  })

  it('maps a response without status to signed_in', async () => {
    const { auth } = setup(async () => json(200, { access_token: 'a', token_type: 'bearer' }))
    expect(await auth.appleLogin(payload)).toMatchObject({ status: 'signed_in', access_token: 'a' })
  })

  it('maps account_choice', async () => {
    const { auth } = setup(async () =>
      json(200, { status: 'account_choice', pending_token: SECRET, email: 'x@y.z', can_create: false }))
    expect(await auth.appleLogin(payload)).toEqual({
      status: 'account_choice', pendingToken: SECRET, email: 'x@y.z', canCreate: false,
    })
  })
})

describe('completeAppleSignup', () => {
  it('posts the pending token and returns the session', async () => {
    const { auth, fetchMock } = setup(async () => json(200, { access_token: 'a', token_type: 'bearer', is_new_user: true }))
    expect(await auth.completeAppleSignup(SECRET)).toMatchObject({ access_token: 'a', is_new_user: true })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/apple/complete-signup')
  })

  it('throws the server code without the token or reporting it', async () => {
    const { auth, reportError } = setup(async () => json(400, { detail: 'APPLE_PENDING_INVALID' }))
    const err = (await auth.completeAppleSignup(SECRET).catch((e: unknown) => e)) as ApiError
    expect(err.message).toBe('APPLE_PENDING_INVALID')
    expect(err.status).toBe(400)
    expect(JSON.stringify([err.message, ...reportError.mock.calls.map(String)])).not.toContain(SECRET)
  })
})

describe('connectApple / connectPendingApple', () => {
  it('maps connected and reauth_required', async () => {
    const connected = setup(async () => json(200, { status: 'connected' }))
    expect(await connected.account.connectApple({ identity_token: 'i', nonce: 'n' })).toEqual({ status: 'connected' })

    const reauth = setup(async () => json(200, { status: 'reauth_required', pending_token: SECRET }))
    expect(await reauth.account.connectApple({ identity_token: 'i', nonce: 'n' })).toEqual({
      status: 'reauth_required', pendingToken: SECRET,
    })
  })

  it('sends the password or code with the pending token', async () => {
    const { account, fetchMock } = setup(async () => json(200, { status: 'connected' }))
    await account.connectPendingApple(SECRET, { code: '123456' })
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
    expect(body).toEqual({ pending_token: SECRET, current_password: null, code: '123456' })
  })

  it('surfaces error codes without leaking the token', async () => {
    const { account, reportError } = setup(async () => json(409, { detail: 'APPLE_LINKED_ELSEWHERE' }))
    const err = (await account.connectPendingApple(SECRET).catch((e: unknown) => e)) as ApiError
    expect(err.message).toBe('APPLE_LINKED_ELSEWHERE')
    expect(JSON.stringify([err.message, ...reportError.mock.calls.map(String)])).not.toContain(SECRET)
  })
})
