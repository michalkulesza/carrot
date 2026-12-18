import { createElement as h, type ReactNode } from 'react'
import { QueryClient, useQueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SessionQueryProvider from '../../../../apps/mobile/src/context/SessionQueryProvider'
import type { ApiClient } from '../../src/api/client'
import { ApiClientProvider } from '../../src/api/context'
import { useHouseholdList } from '../../src/hooks/useHouseholdList'
import type { HouseholdOut } from '../../src/types'
import { createTestRoot, settle } from './renderHooks'

type PersistedClient = Parameters<Parameters<typeof SessionQueryProvider>[0]['persister']['persistClient']>[0]
type TestUser = { id: string; active: string | null }

const HOME = { id: 'h1', name: 'Home' } as HouseholdOut
const EMPTY_USER: TestUser = { id: 'empty', active: null }
const REAL_USER: TestUser = { id: 'real', active: 'h1' }

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

// Like the app: data under a minute old is fresh.
const createClient = () => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: false } } })

const createDisk = () => {
  const disk: { stored: PersistedClient | undefined; frozen: boolean } = { stored: undefined, frozen: false }
  const persister = {
    persistClient: (client: PersistedClient) => {
      if (!disk.frozen) disk.stored = structuredClone(client)
    },
    restoreClient: () => structuredClone(disk.stored),
    removeClient: () => {
      disk.stored = undefined
    },
  }

  return { disk, persister }
}

let roots: ReturnType<typeof createTestRoot>[] = []

const createApp = (listHouseholds: () => Promise<HouseholdOut[]>, persister = createDisk().persister) => {
  const api = { listHouseholds } as unknown as ApiClient
  const refreshUser = vi.fn(async () => {})
  const root = createTestRoot()
  roots.push(root)
  const seen: string[] = []
  const app = { current: null as ReturnType<typeof useHouseholdList> | null, client: null as QueryClient | null }

  const Probe = ({ user }: { user: TestUser | null }) => {
    app.client = useQueryClient()
    app.current = useHouseholdList({ enabled: user !== null, activeHouseholdId: user?.active ?? null, refreshUser })
    seen.push(`${user?.id ?? 'signed-out'}:${app.current.status}`)

    return null
  }

  const show = async (user: TestUser | null) => {
    const children: ReactNode = h(ApiClientProvider, { client: api, children: h(Probe, { user }) })
    await root.render(
      h(SessionQueryProvider, {
        userId: user?.id ?? null,
        createClient,
        persister,
        maxAge: 86_400_000,
        buster: '1',
        children,
      }),
    )
    await settle()
  }

  return { app, seen, show, refreshUser, unmount: root.unmount }
}

beforeEach(() => {
  roots = []
})

afterEach(async () => {
  for (const root of roots) await root.unmount()
})

describe('switching accounts', () => {
  it('requests the new account its own households within the fresh period', async () => {
    const list = vi.fn<() => Promise<HouseholdOut[]>>().mockResolvedValueOnce([]).mockResolvedValue([HOME])
    const { app, seen, show } = createApp(list)

    await show(EMPTY_USER)
    expect(app.current?.status).toBe('empty')
    await show(null)
    await show(REAL_USER)

    expect(list).toHaveBeenCalledTimes(2)
    expect(app.current?.households).toEqual([HOME])
    expect(seen).not.toContain('real:empty')
  })

  it('does the same when one account directly replaces another', async () => {
    const list = vi.fn<() => Promise<HouseholdOut[]>>().mockResolvedValueOnce([]).mockResolvedValue([HOME])
    const { app, seen, show } = createApp(list)

    await show(EMPTY_USER)
    await show({ ...REAL_USER, active: null })

    expect(app.current?.households).toEqual([HOME])
    expect(seen).not.toContain('real:empty')
  })

  it('ignores a response and a write that arrive after the previous account left', async () => {
    const late = deferred<HouseholdOut[]>()
    const list = vi.fn<() => Promise<HouseholdOut[]>>().mockReturnValueOnce(late.promise).mockResolvedValue([HOME])
    const { app, show } = createApp(list)

    await show(EMPTY_USER)
    const previousClient = app.client!
    await show(null)
    await show(REAL_USER)
    await settle(() => {
      late.resolve([])
      previousClient.setQueryData(['households'], [])
      previousClient.setQueryData(['recipes'], ['theirs'])
    })

    expect(app.current?.households).toEqual([HOME])
    expect(app.client!.getQueryData(['recipes'])).toBeUndefined()
  })

  it("drops another account's cache left on disk when the app was killed before it was emptied", async () => {
    const { disk, persister } = createDisk()
    const first = createApp(async () => [], persister)
    await first.show(EMPTY_USER)
    expect(disk.stored?.clientState.queries).toHaveLength(1)
    disk.frozen = true
    await first.show(null)
    await first.unmount()
    disk.frozen = false

    const list = vi.fn(async () => [HOME])
    const second = createApp(list, persister)
    await second.show(null)
    await second.show(REAL_USER)

    expect(list).toHaveBeenCalledTimes(1)
    expect(second.seen).not.toContain('real:empty')
    expect(second.app.current?.households).toEqual([HOME])
  })

  it('leaves an emptied cache on disk after signing out', async () => {
    const { disk, persister } = createDisk()
    const { show } = createApp(async () => [HOME], persister)
    await show(REAL_USER)
    await show(null)

    expect(disk.stored?.clientState.queries).toEqual([])
  })

  it('restores the same account its own cache', async () => {
    const { persister } = createDisk()
    const first = createApp(async () => [HOME], persister)
    await first.show(REAL_USER)
    const list = vi.fn(async () => [HOME])
    const second = createApp(list, persister)
    await second.show(REAL_USER)

    expect(second.app.current?.households).toEqual([HOME])
    expect(list).not.toHaveBeenCalled()
  })
})

describe('useHouseholdList', () => {
  it('shows a failed request as an error and recovers on retry', async () => {
    const list = vi.fn<() => Promise<HouseholdOut[]>>().mockRejectedValueOnce(new Error('down')).mockResolvedValue([])
    const { app, seen, show } = createApp(list)

    await show(EMPTY_USER)
    expect(app.current?.status).toBe('error')
    expect(seen).not.toContain('empty:empty')

    await settle(() => app.current?.retry())
    expect(app.current?.status).toBe('empty')
  })

  it('refetches both sides when an empty list contradicts the active household', async () => {
    const list = vi.fn<() => Promise<HouseholdOut[]>>().mockResolvedValueOnce([]).mockResolvedValue([HOME])
    const { app, seen, show, refreshUser } = createApp(list)

    await show(REAL_USER)

    expect(list).toHaveBeenCalledTimes(2)
    expect(refreshUser).toHaveBeenCalledTimes(1)
    expect(app.current?.status).toBe('ready')
    expect(seen).not.toContain('real:empty')
  })

  it('gives up with an error, not a loop, when they keep disagreeing, and retries on request', async () => {
    const list = vi.fn<() => Promise<HouseholdOut[]>>().mockResolvedValue([])
    const { app, show } = createApp(list)

    await show(REAL_USER)
    await settle()
    expect(list).toHaveBeenCalledTimes(2)
    expect(app.current?.status).toBe('error')

    list.mockResolvedValue([HOME])
    await settle(() => app.current?.retry())
    expect(app.current?.status).toBe('ready')
  })
})
