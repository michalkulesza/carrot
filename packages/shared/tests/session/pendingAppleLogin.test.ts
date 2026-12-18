import { describe, expect, it } from 'vitest'
import {
  canOffer,
  claimForUser,
  createPendingAppleLogin,
  isExpired,
  markOffered,
  releaseOnSignOut,
} from '../../src/utils/pendingAppleLogin'

const MINUTE = 60 * 1000
const fresh = () => createPendingAppleLogin({ pendingToken: 'tok', email: 'a@b.c', canCreate: true }, 1000)

describe('pendingAppleLogin', () => {
  it('creates an unowned, unoffered login that lasts 25 minutes', () => {
    const pending = fresh()
    expect(pending).toMatchObject({ token: 'tok', email: 'a@b.c', canCreate: true, ownerId: null, isOffered: false })
    expect(isExpired(pending, 1000 + 25 * MINUTE - 1)).toBe(false)
    expect(isExpired(pending, 1000 + 25 * MINUTE)).toBe(true)
  })

  it('binds to the first user that claims it', () => {
    expect(claimForUser(fresh(), 'u1')?.ownerId).toBe('u1')
  })

  it('keeps the same reference for the same owner', () => {
    const owned = claimForUser(fresh(), 'u1')!
    expect(claimForUser(owned, 'u1')).toBe(owned)
  })

  it('refuses a different user', () => {
    expect(claimForUser(claimForUser(fresh(), 'u1'), 'u2')).toBeNull()
  })

  it('claims nothing when there is no pending login', () => {
    expect(claimForUser(null, 'u1')).toBeNull()
  })

  it('keeps an unowned login through a stray sign-out', () => {
    const pending = fresh()
    expect(releaseOnSignOut(pending)).toBe(pending)
  })

  it('drops an owned login on sign-out', () => {
    expect(releaseOnSignOut(claimForUser(fresh(), 'u1'))).toBeNull()
  })

  it('marks as offered without changing the rest', () => {
    const pending = fresh()
    expect(markOffered(pending)).toEqual({ ...pending, isOffered: true })
  })

  it('offers only to the owner, once, before it expires', () => {
    const owned = claimForUser(fresh(), 'u1')!
    expect(canOffer(owned, 'u1', 2000)).toBe(true)
    expect(canOffer(owned, 'u2', 2000)).toBe(false)
    expect(canOffer(fresh(), 'u1', 2000)).toBe(false)
    expect(canOffer(markOffered(owned), 'u1', 2000)).toBe(false)
    expect(canOffer(owned, 'u1', 1000 + 25 * MINUTE)).toBe(false)
    expect(canOffer(null, 'u1', 2000)).toBe(false)
  })
})
