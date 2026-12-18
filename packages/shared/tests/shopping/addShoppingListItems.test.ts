import { afterEach, expect, it, vi } from 'vitest'
import { createApiCore } from '../../src/api/core'
import { PartialBulkError } from '../../src/api/errors'
import type { LiveEvents } from '../../src/api/live'
import { createShoppingListApi } from '../../src/api/shoppingList'
import type { ShoppingListItemInput } from '../../src/types'

const SERVER_ITEM_LIMIT = 500

const makeItems = (count: number): ShoppingListItemInput[] =>
  Array.from({ length: count }, (_, index) => ({ id: `id-${index}`, text: `item ${index}`, category: 'other' }))

const stubServer = () => {
  const batches: ShoppingListItemInput[][] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const { items } = JSON.parse(init.body as string) as { items: ShoppingListItemInput[] }
      batches.push(items)

      return new Response(JSON.stringify(items), { status: items.length > SERVER_ITEM_LIMIT ? 422 : 201 })
    })
  )

  return batches
}

const createApi = () =>
  createShoppingListApi(
    createApiCore({ baseUrl: '', getAuthHeaders: () => ({}), reportError: vi.fn() }),
    {} as LiveEvents
  )

afterEach(() => vi.unstubAllGlobals())

it('splits adds above the server limit and returns every item in order', async () => {
  const batches = stubServer()
  const items = makeItems(SERVER_ITEM_LIMIT + 1)

  await expect(createApi().addShoppingListItems(items)).resolves.toEqual(items)
  expect(batches.map((batch) => batch.length)).toEqual([SERVER_ITEM_LIMIT, 1])
})

it('sends an add at the limit as one request', async () => {
  const batches = stubServer()

  await createApi().addShoppingListItems(makeItems(SERVER_ITEM_LIMIT))
  expect(batches).toHaveLength(1)
})

it('reports how many items were saved when a later batch fails', async () => {
  const responses = [new Response('[]', { status: 201 }), new Response('{}', { status: 503 })]
  vi.stubGlobal('fetch', vi.fn(async () => responses.shift()))

  const error = await createApi()
    .addShoppingListItems(makeItems(SERVER_ITEM_LIMIT + 1))
    .catch((e: unknown) => e)
  expect(error).toBeInstanceOf(PartialBulkError)
  expect(error).toMatchObject({ succeeded: SERVER_ITEM_LIMIT, total: SERVER_ITEM_LIMIT + 1 })
})
