import { describe, expect, it } from 'vitest'
import { safeHttpUrl } from '../src/utils/safeHttpUrl'

describe('safeHttpUrl', () => {
  it('keeps http and https urls', () => {
    expect(safeHttpUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
    expect(safeHttpUrl(' http://example.com ')).toBe('http://example.com')
  })

  it('rejects other schemes, junk and empty values', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl('JaVaScRiPt:alert(1)')).toBeNull()
    expect(safeHttpUrl('data:text/html,<script>')).toBeNull()
    expect(safeHttpUrl('not a url')).toBeNull()
    expect(safeHttpUrl('')).toBeNull()
    expect(safeHttpUrl(null)).toBeNull()
    expect(safeHttpUrl(undefined)).toBeNull()
  })
})
