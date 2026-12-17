import { describe, expect, it } from 'vitest'
import { translateUnit } from '../src/utils/translateUnit'

const fakeT = (key: string, options: { count: number; defaultValue: string }) =>
  `${key}|${options.count}|${options.defaultValue}`

describe('translateUnit', () => {
  it('passes the quantity as count for countable units', () => {
    expect(translateUnit(fakeT, 'clove', '3')).toBe('units.clove|3|clove')
    expect(translateUnit(fakeT, 'Slice', '1-2')).toBe('units.slice|2|Slice')
  })

  it('keeps metric abbreviations invariant', () => {
    expect(translateUnit(fakeT, 'g', '500')).toBe('units.g|1|g')
    expect(translateUnit(fakeT, 'ml', '250')).toBe('units.ml|1|ml')
  })

  it('uses count 1 when there is no quantity', () => {
    expect(translateUnit(fakeT, 'can', '')).toBe('units.can|1|can')
  })
})
