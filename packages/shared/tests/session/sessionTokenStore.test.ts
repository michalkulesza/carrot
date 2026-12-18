import { describe, expect, it } from 'vitest'
import { createSessionTokenStore } from '../../src/utils/sessionTokenStore'

const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })

  return { promise, resolve }
}

const setup = (initial: string | null = 'old') => {
  let memory = initial
  let disk = initial
  const gates: Array<Promise<void>> = []
  let failNextPersist = false
  const store = createSessionTokenStore({
    persist: async (token) => {
      const gate = gates.shift()
      if (gate) await gate
      if (failNextPersist) {
        failNextPersist = false
        throw new Error('keychain write failed')
      }
      disk = token
    },
    erase: async () => {
      disk = null
    },
    getToken: () => memory,
    setToken: (token) => {
      memory = token
    },
  })

  return {
    store,
    state: () => ({ memory, disk }),
    gateNextPersist: () => {
      const gate = deferred()
      gates.push(gate.promise)

      return gate
    },
    failNextPersist: () => {
      failNextPersist = true
    },
  }
}

describe('createSessionTokenStore', () => {
  it('save persists then sets the in-memory token', async () => {
    const t = setup(null)
    await t.store.save('a')
    expect(t.state()).toEqual({ memory: 'a', disk: 'a' })
  })

  it('save propagates a persist error and leaves the old token', async () => {
    const t = setup('old')
    t.failNextPersist()
    await expect(t.store.save('a')).rejects.toThrow('keychain write failed')
    expect(t.state()).toEqual({ memory: 'old', disk: 'old' })
  })

  it('clear drops the in-memory token before erasing', async () => {
    const t = setup('old')
    await t.store.clear()
    expect(t.state()).toEqual({ memory: null, disk: null })
  })

  it('replace swaps the token when the current one still matches', async () => {
    const t = setup('old')
    expect(await t.store.replace('old', 'new')).toBe(true)
    expect(t.state()).toEqual({ memory: 'new', disk: 'new' })
  })

  it('replace does nothing when the token changed', async () => {
    const t = setup('other')
    expect(await t.store.replace('old', 'new')).toBe(false)
    expect(t.state()).toEqual({ memory: 'other', disk: 'other' })
  })

  it('keeps the old token and rethrows when persisting the replacement fails', async () => {
    const t = setup('old')
    t.failNextPersist()
    await expect(t.store.replace('old', 'new')).rejects.toThrow()
    expect(t.state()).toEqual({ memory: 'old', disk: 'old' })
  })

  it('a renewal finishing during logout cannot bring the session back', async () => {
    const t = setup('old')
    const gate = t.gateNextPersist()
    const replacing = t.store.replace('old', 'new')
    const clearing = t.store.clear()
    gate.resolve()
    await replacing
    await clearing
    expect(t.state()).toEqual({ memory: null, disk: null })
  })

  it('a queued renewal is dropped after a different sign-in', async () => {
    const t = setup('old')
    const gate = t.gateNextPersist()
    const saving = t.store.save('other-user')
    const replacing = t.store.replace('old', 'new')
    gate.resolve()
    await saving
    expect(await replacing).toBe(false)
    expect(t.state()).toEqual({ memory: 'other-user', disk: 'other-user' })
  })

  it('a failing task does not break later ones', async () => {
    const t = setup('old')
    t.failNextPersist()
    await expect(t.store.save('a')).rejects.toThrow()
    await t.store.save('b')
    expect(t.state()).toEqual({ memory: 'b', disk: 'b' })
  })
})
