import { describe, expect, it } from 'vitest'
import { defaultWeekStartDay } from '../src/utils/defaultWeekStart'

describe('defaultWeekStartDay', () => {
  it('starts the week on Monday for European locales', () => {
    expect(defaultWeekStartDay('pl')).toBe(1)
    expect(defaultWeekStartDay('de')).toBe(1)
    expect(defaultWeekStartDay('fr')).toBe(1)
  })

  it('starts the week on Sunday for US-style regions', () => {
    expect(defaultWeekStartDay('en-US')).toBe(0)
  })

  it('falls back to Monday for an invalid locale', () => {
    expect(defaultWeekStartDay('not a locale!')).toBe(1)
  })
})
