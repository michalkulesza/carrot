import { describe, expect, it } from 'vitest'
import { captureFieldChanges, revertFieldChanges } from '../../src/utils/preferenceRollback'
import { createServingSaveQueue } from '../../src/utils/servingSaveQueue'

describe('per-field rollback', () => {
  it('reverts only fields still holding this mutation optimistic value', () => {
    const before = { language: 'en', unit_system: 'metric', week_start_day: 1 }
    const changes = captureFieldChanges(before, { language: 'pl', unit_system: 'imperial' })
    // A newer update changed unit_system again after this mutation's optimistic write.
    const current = { language: 'pl', unit_system: 'original', week_start_day: 0 }
    expect(revertFieldChanges(current, changes)).toEqual({ language: 'en', unit_system: 'original', week_start_day: 0 })
  })

  it('compares arrays by value and returns current when nothing reverts', () => {
    const changes = captureFieldChanges({ personal_allergens: null }, { personal_allergens: ['milk'] })
    const current = { personal_allergens: ['egg'] }
    expect(revertFieldChanges(current, changes)).toBe(current)
    expect(revertFieldChanges({ personal_allergens: ['milk'] }, changes)).toEqual({ personal_allergens: null })
  })
})

const deferred = () => {
  let resolve!: (v: unknown) => void
  let reject!: (e: unknown) => void
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('serving save queue', () => {
  it('keys pending work by recipe and drops it on clear', async () => {
    const calls: [string, number][] = []
    const gate = deferred()
    const queue = createServingSaveQueue({
      save: (id, n) => {
        calls.push([id, n])
        return gate.promise
      },
      onSaved: () => {},
      onFailed: () => {},
    })
    queue.request('a', 2)
    queue.request('a', 3)
    expect(queue.hasPendingFor('a')).toBe(true)
    expect(queue.hasPendingFor('b')).toBe(false)
    expect(queue.hasPendingFor(undefined)).toBe(false)
    queue.clear()
    gate.resolve({})
    await Promise.resolve()
    await Promise.resolve()
    expect(calls).toEqual([['a', 2]])
  })

  it('coalesces taps to the latest value', async () => {
    const calls: [string, number][] = []
    const gates = [deferred(), deferred()]
    const queue = createServingSaveQueue({
      save: (id, n) => {
        calls.push([id, n])
        return gates[calls.length - 1]!.promise
      },
      onSaved: () => {},
      onFailed: () => {},
    })
    queue.request('a', 2)
    queue.request('a', 3)
    queue.request('a', 4)
    gates[0]!.resolve({})
    await new Promise((r) => setTimeout(r, 0))
    expect(calls).toEqual([['a', 2], ['a', 4]])
    gates[1]!.resolve({})
  })

  it('reports a failure of the latest request only', async () => {
    const failures: [string, unknown][] = []
    const gates = [deferred(), deferred()]
    let n = 0
    const queue = createServingSaveQueue({
      save: () => gates[n++]!.promise,
      onSaved: () => {},
      onFailed: (id, e) => failures.push([id, e]),
    })
    queue.request('a', 2)
    queue.request('a', 3)
    gates[0]!.reject('boom1')
    await new Promise((r) => setTimeout(r, 0))
    expect(failures).toEqual([])
    gates[1]!.reject('boom2')
    await new Promise((r) => setTimeout(r, 0))
    expect(failures).toEqual([['a', 'boom2']])
  })
})
