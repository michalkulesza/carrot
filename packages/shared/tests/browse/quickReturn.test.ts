import { describe, expect, it } from 'vitest'
import { computeNextVisibility } from '../../src/browse/quickReturn'

const base = { maxDistance: 1000, staticHeight: 100, anchor: -1, visible: false, deadZone: 8 }

describe('computeNextVisibility', () => {
  it('hides and anchors at the clamped distance when at or below the static height', () => {
    expect(computeNextVisibility({ ...base, distance: 100, visible: true, anchor: 300 })).toEqual({
      visible: false,
      anchor: 100,
    })
  })

  it('clamps top rubber-banding to zero', () => {
    expect(computeNextVisibility({ ...base, distance: -80, visible: true, anchor: 300 })).toEqual({
      visible: false,
      anchor: 0,
    })
  })

  it('clamps bottom rubber-banding to maxDistance without flipping visibility', () => {
    expect(computeNextVisibility({ ...base, distance: 1060, visible: true, anchor: 1000 })).toEqual({
      visible: true,
      anchor: 1000,
    })
  })

  it('stays hidden for short lists', () => {
    expect(computeNextVisibility({ ...base, distance: 500, maxDistance: -20, visible: true })).toEqual({
      visible: false,
      anchor: 0,
    })
  })

  it('anchors without changing visibility on first sample past the static height', () => {
    expect(computeNextVisibility({ ...base, distance: 300 })).toEqual({ visible: false, anchor: 300 })
  })

  it('shows when scrolling up beyond the dead zone and moves the anchor', () => {
    expect(computeNextVisibility({ ...base, distance: 291, anchor: 300 })).toEqual({ visible: true, anchor: 291 })
  })

  it('hides when scrolling down beyond the dead zone and moves the anchor', () => {
    expect(computeNextVisibility({ ...base, distance: 309, anchor: 300, visible: true })).toEqual({
      visible: false,
      anchor: 309,
    })
  })

  it('keeps state and anchor inside the dead zone', () => {
    expect(computeNextVisibility({ ...base, distance: 296, anchor: 300, visible: true })).toEqual({
      visible: true,
      anchor: 300,
    })
  })
})
