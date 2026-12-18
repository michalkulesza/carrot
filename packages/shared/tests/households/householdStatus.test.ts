import { describe, expect, it } from 'vitest'
import { getHouseholdMismatch, getHouseholdStatus } from '../../src/utils/householdStatus'

const loadedEmpty = {
  households: [],
  activeHouseholdId: null,
  isError: false,
  isFetching: false,
  isPaused: false,
  isConfirmed: true,
  mismatchUnresolved: false,
}

describe('getHouseholdStatus', () => {
  it('says "empty" only for a loaded empty list without an active household', () => {
    expect(getHouseholdStatus(loadedEmpty)).toBe('empty')
    expect(getHouseholdStatus({ ...loadedEmpty, activeHouseholdId: 'h1' })).toBe('loading')
    expect(getHouseholdStatus({ ...loadedEmpty, activeHouseholdId: 'h1', mismatchUnresolved: true })).toBe('error')
  })

  it('is loading, then an error, while nothing was ever loaded', () => {
    const missing = { ...loadedEmpty, households: undefined, isConfirmed: false }
    expect(getHouseholdStatus({ ...missing, isFetching: true })).toBe('loading')
    expect(getHouseholdStatus({ ...missing, isError: true })).toBe('error')
    expect(getHouseholdStatus({ ...missing, isPaused: true })).toBe('error')
  })

  it('does not trust a stale empty list from disk until it was refetched', () => {
    const restored = { ...loadedEmpty, isConfirmed: false }
    expect(getHouseholdStatus({ ...restored, isFetching: true })).toBe('loading')
    expect(getHouseholdStatus({ ...restored, isError: true })).toBe('error')
  })

  it('keeps showing loaded households when a later refetch fails', () => {
    expect(getHouseholdStatus({ ...loadedEmpty, households: [{ id: 'h1' }], isError: true })).toBe('ready')
  })
})

describe('getHouseholdMismatch', () => {
  it('reports an active household the loaded list does not contain', () => {
    expect(getHouseholdMismatch([], 'h1')).toBe('h1')
    expect(getHouseholdMismatch([{ id: 'h2' }], 'h1')).toBe('h1')
    expect(getHouseholdMismatch([{ id: 'h1' }], 'h1')).toBeNull()
    expect(getHouseholdMismatch([], null)).toBeNull()
    expect(getHouseholdMismatch(undefined, 'h1')).toBeNull()
  })
})
