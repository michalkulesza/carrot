import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analytics, registerAnalyticsAdapter, sanitizeProps, type AnalyticsAdapter } from '../../src/analytics'
import type { AnalyticsEventName, AnalyticsEvents } from '../../src/analytics'

const createAdapter = () => {
  const calls: string[] = []
  const adapter: AnalyticsAdapter = {
    track: vi.fn((event: string) => void calls.push(`track:${event}`)),
    identify: vi.fn((id: string) => void calls.push(`identify:${id}`)),
    reset: vi.fn(() => void calls.push('reset')),
    setConsent: vi.fn((granted: boolean) => void calls.push(`consent:${granted}`)),
    setProfile: vi.fn(() => void calls.push('profile')),
  }
  return { adapter, calls }
}

describe('analytics facade', () => {
  beforeEach(() => {
    registerAnalyticsAdapter(null)
    analytics.reset()
  })

  it('is a no-op without an adapter', () => {
    expect(() => {
      analytics.identify('u1')
      analytics.track('browse_view_toggled', { view: 'grid' })
      analytics.setConsent(true)
    }).not.toThrow()
  })

  it('sends nothing before consent is granted', () => {
    const { adapter } = createAdapter()
    registerAnalyticsAdapter(adapter)

    analytics.identify('u1')
    analytics.track('browse_view_toggled', { view: 'grid' })

    expect(adapter.track).not.toHaveBeenCalled()
    expect(adapter.identify).not.toHaveBeenCalled()
  })

  it('replays identity and early events in order once consent is granted', () => {
    const { adapter, calls } = createAdapter()
    registerAnalyticsAdapter(adapter)

    analytics.identify('u1')
    analytics.setProfile({ language: 'en', household_member: true })
    analytics.track('sign_up_completed', { sign_up_method: 'email' })
    analytics.setConsent(true)

    expect(calls).toEqual(['consent:true', 'identify:u1', 'profile', 'track:sign_up_completed'])
  })

  it('drops pending events and stays silent when consent is denied', () => {
    const { adapter } = createAdapter()
    registerAnalyticsAdapter(adapter)

    analytics.track('sign_up_completed', { sign_up_method: 'google' })
    analytics.setConsent(false)
    analytics.track('browse_view_toggled', { view: 'list' })

    expect(adapter.track).not.toHaveBeenCalled()
    expect(adapter.setConsent).toHaveBeenCalledWith(false)
  })

  it('tracks directly once granted and removes empty properties', () => {
    const { adapter } = createAdapter()
    registerAnalyticsAdapter(adapter)
    analytics.setConsent(true)

    analytics.track('browse_filter_applied', {
      filter_group: 'diet',
      filter_value: 'vegan',
      result_count: undefined,
    })

    expect(adapter.track).toHaveBeenCalledWith('browse_filter_applied', {
      filter_group: 'diet',
      filter_value: 'vegan',
    })
  })

  it('reset clears identity, opts out and restarts consent', () => {
    const { adapter } = createAdapter()
    registerAnalyticsAdapter(adapter)
    analytics.identify('u1')
    analytics.setConsent(true)

    analytics.reset()
    analytics.track('browse_view_toggled', { view: 'grid' })

    expect(adapter.reset).toHaveBeenCalled()
    expect(adapter.setConsent).toHaveBeenLastCalledWith(false)
    expect(adapter.track).not.toHaveBeenCalled()
  })

  it('swallows adapter failures', () => {
    const { adapter } = createAdapter()
    adapter.track = () => {
      throw new Error('boom')
    }
    registerAnalyticsAdapter(adapter)
    analytics.setConsent(true)

    expect(() => analytics.track('browse_view_toggled', { view: 'grid' })).not.toThrow()
  })
})

describe('sanitizeProps', () => {
  it('drops undefined, null, empty strings and non-finite numbers but keeps zero and false', () => {
    expect(
      sanitizeProps({ a: undefined, b: null, c: '', d: 0, e: false, f: NaN, g: 'x', h: 3 }),
    ).toEqual({ d: 0, e: false, g: 'x', h: 3 })
  })
})

describe('event catalog types', () => {
  it('requires the declared properties', () => {
    analytics.track('browse_sort_changed', { sort: 'newest' })
    // @ts-expect-error missing required sort
    analytics.track('browse_sort_changed', {})
    // @ts-expect-error unknown event name
    analytics.track('not_an_event', {})
    // @ts-expect-error wrong property type
    analytics.track('browse_favourites_toggled', { selected: 'yes' })

    const names: AnalyticsEventName[] = ['sign_up_completed']
    const props: AnalyticsEvents['sign_up_completed'] = { sign_up_method: 'google' }
    expect(names).toHaveLength(1)
    expect(props.sign_up_method).toBe('google')
  })
})
