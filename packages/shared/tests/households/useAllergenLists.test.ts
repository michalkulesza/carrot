import { createElement as h } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../src/api/client'
import { ApiClientProvider } from '../../src/api/context'
import { useAllergenLists } from '../../src/hooks/useAllergenLists'
import type { HouseholdOut, MemberOut, UserPreferences } from '../../src/types'
import { createTestRoot, settle } from './renderHooks'

const ME = 'me'

const household = (allergens: string[] | null): HouseholdOut => ({ id: 'h1', name: 'Home', allergens }) as HouseholdOut
const member = (role: 'admin' | 'member'): MemberOut => ({ user_id: ME, role }) as MemberOut
const prefs = (personal: string[] | null): UserPreferences => ({ personal_allergens: personal }) as UserPreferences

interface Setup {
  household?: HouseholdOut | null
  isLoadingHouseholds?: boolean
  listMembers?: () => Promise<MemberOut[]>
  getPreferences?: () => Promise<UserPreferences>
}

let roots: ReturnType<typeof createTestRoot>[] = []

afterEach(async () => {
  for (const root of roots) await root.unmount()
  roots = []
})

const mount = async ({
  household: active = null,
  isLoadingHouseholds = false,
  listMembers = async () => [member('member')],
  getPreferences = async () => prefs([]),
}: Setup) => {
  const api = { listMembers, getPreferences } as unknown as ApiClient
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const root = createTestRoot()
  roots.push(root)
  const result = { current: null as ReturnType<typeof useAllergenLists> | null, client }

  const Probe = () => {
    result.current = useAllergenLists({ activeHousehold: active, isLoadingHouseholds, userId: ME })

    return null
  }

  await root.render(
    h(QueryClientProvider, { client, children: h(ApiClientProvider, { client: api, children: h(Probe) }) })
  )
  await settle()

  return result
}

describe('useAllergenLists', () => {
  it('gives an admin both lists, the union as avoided and edit rights', async () => {
    const result = await mount({
      household: household(['milk', 'egg']),
      listMembers: async () => [member('admin')],
      getPreferences: async () => prefs(['egg', 'soy']),
    })

    expect(result.current).toMatchObject({
      isLoading: false,
      personal: ['egg', 'soy'],
      household: { id: 'h1', name: 'Home', allergens: ['milk', 'egg'], canEdit: true },
    })
    expect([...result.current!.avoided].sort()).toEqual(['egg', 'milk', 'soy'])
  })

  it('gives a member both lists without edit rights on the household', async () => {
    const result = await mount({ household: household(['milk']), getPreferences: async () => prefs(['soy']) })

    expect(result.current).toMatchObject({
      isLoading: false,
      personal: ['soy'],
      household: { allergens: ['milk'], canEdit: false },
    })
    expect([...result.current!.avoided].sort()).toEqual(['milk', 'soy'])
  })

  it('has only the personal list without a household', async () => {
    const result = await mount({ getPreferences: async () => prefs(['soy']) })

    expect(result.current).toMatchObject({ isLoading: false, personal: ['soy'], household: null, avoided: ['soy'] })
  })

  it('treats null lists as empty', async () => {
    const result = await mount({
      household: household(null),
      listMembers: async () => [member('admin')],
      getPreferences: async () => prefs(null),
    })

    expect(result.current).toMatchObject({
      personal: [],
      household: { allergens: [], canEdit: true },
      avoided: [],
    })
  })

  it('is loading while the households load', async () => {
    const result = await mount({ isLoadingHouseholds: true })

    expect(result.current?.isLoading).toBe(true)
  })

  it('is loading while the role is unknown', async () => {
    let release!: (members: MemberOut[]) => void
    const pending = new Promise<MemberOut[]>((resolve) => {
      release = resolve
    })
    const result = await mount({ household: household(['milk']), listMembers: () => pending })
    expect(result.current?.isLoading).toBe(true)

    await settle(() => release([member('admin')]))
    expect(result.current).toMatchObject({ isLoading: false })
    expect(result.current?.household?.canEdit).toBe(true)
  })

  it('is loading until the personal list is loaded', async () => {
    const result = await mount({ getPreferences: () => new Promise<UserPreferences>(() => {}) })

    expect(result.current?.isLoading).toBe(true)
  })

  it('cannot edit the household when the members request fails', async () => {
    const result = await mount({
      household: household(['milk']),
      listMembers: vi.fn().mockRejectedValue(new Error('down')),
      getPreferences: async () => prefs(['egg']),
    })

    expect(result.current).toMatchObject({ isLoading: false, personal: ['egg'] })
    expect(result.current?.household?.canEdit).toBe(false)
  })

  it('flips only canEdit when the user is promoted or demoted', async () => {
    const result = await mount({ household: household(['milk']), getPreferences: async () => prefs(['egg']) })
    const before = result.current!
    expect(before.household?.canEdit).toBe(false)

    await settle(() => result.client.setQueryData(['members', 'h1'], [member('admin')]))
    const promoted = result.current!
    expect(promoted.household?.canEdit).toBe(true)
    expect(promoted.personal).toBe(before.personal)
    expect(promoted.avoided).toBe(before.avoided)
    expect(promoted.household?.allergens).toBe(before.household?.allergens)

    await settle(() => result.client.setQueryData(['members', 'h1'], [member('member')]))
    expect(result.current!.household?.canEdit).toBe(false)
    expect(result.current!.personal).toBe(before.personal)
  })

  it('keeps references stable between renders', async () => {
    const result = await mount({ household: household(['milk']), getPreferences: async () => prefs(['egg']) })
    const first = result.current!
    await settle()

    expect(result.current!.personal).toBe(first.personal)
    expect(result.current!.household).toBe(first.household)
    expect(result.current!.avoided).toBe(first.avoided)
  })
})
