import { describe, expect, it } from 'vitest'
import { releaseSettledKeys, selectBuyAgainVisible } from '../../src/hooks/useBuyAgain'
import { shoppingItemDisplayName, shoppingItemNameKey } from '../../src/utils/shoppingItemName'
import type { BuyAgainSuggestion, ShoppingListItem } from '../../src/types'

describe('shoppingItemNameKey', () => {
  it.each([
    ['1 l milk', 'milk'],
    ['Milk ', 'milk'],
    ['2½ tbsp fish sauce', 'fish sauce'],
    ['2bananas', '2bananas'],
    ['500 g beef mince', 'beef mince'],
    ['3 cloves garlic', 'garlic'],
    ['Olive   Oil', 'olive oil'],
  ])('%s -> %s', (input, expected) => {
    expect(shoppingItemNameKey(input)).toBe(expected)
  })

  it('builds a display name', () => {
    expect(shoppingItemDisplayName('1 l milk')).toBe('Milk')
  })
})

const sug = (name: string): BuyAgainSuggestion => ({ name, category: 'produce', count: 1 })
const item = (text: string, completed: boolean) => ({ text, completed }) as ShoppingListItem

describe('selectBuyAgainVisible', () => {
  const data = Array.from({ length: 15 }, (_, i) => sug(`item${i}`))

  it('caps at 12 and fills slots from the reserve', () => {
    expect(selectBuyAgainVisible(data, [], new Set())).toHaveLength(12)
    const out = selectBuyAgainVisible(data, [item('2 item0', false)], new Set(['item1']))
    expect(out).toHaveLength(12)
    expect(out[0].name).toBe('item2')
    expect(out[11].name).toBe('item13')
  })

  it('keeps suggestions whose list item is completed', () => {
    const out = selectBuyAgainVisible([sug('Milk')], [item('milk', true)], new Set())
    expect(out).toHaveLength(1)
  })

  it('handles missing data', () => {
    expect(selectBuyAgainVisible(undefined, undefined, new Set())).toEqual([])
  })
})

describe('releaseSettledKeys', () => {
  it('keeps in-flight and not-yet-refetched keys, releases ones a later refetch covers', () => {
    const pending = new Map<string, number | null>([['inflight', null], ['fresh', 100], ['old', 50]])
    expect(releaseSettledKeys(pending, 80)).toBe(true)
    expect([...pending.keys()]).toEqual(['inflight', 'fresh'])
    expect(releaseSettledKeys(pending, 80)).toBe(false)
    expect(releaseSettledKeys(pending, 200)).toBe(true)
    expect([...pending.keys()]).toEqual(['inflight'])
  })
})
