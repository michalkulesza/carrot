import { describe, expect, it } from 'vitest'
import { substituteQueryKey } from '../../src/api/substituteQuery'

describe('substituteQueryKey', () => {
  it('ignores avoid order and casing', () => {
    expect(substituteQueryKey('r1', '1 cup milk', ['Milk', 'egg'])).toEqual(substituteQueryKey('r1', '1 cup milk', ['egg', 'milk']))
  })

  it('normalises line text whitespace and casing', () => {
    expect(substituteQueryKey('r1', ' 1  Cup Milk ', ['milk'])).toEqual(substituteQueryKey('r1', '1 cup milk', ['milk']))
  })

  it('differs when the line text changes', () => {
    expect(substituteQueryKey('r1', '1 cup milk', ['milk'])).not.toEqual(substituteQueryKey('r1', '2 cups milk', ['milk']))
  })
})
