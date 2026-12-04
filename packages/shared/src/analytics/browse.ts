import { activeFilters, type BrowseFilterState, type TaxonomyGroup } from '../taxonomy'
import { analytics } from './analytics'
import type { AnalyticsFilterGroup, AnalyticsView } from './catalog'

export const toAnalyticsFilterGroup = (group: TaxonomyGroup | 'favourite'): AnalyticsFilterGroup =>
  group === 'dishType' ? 'dish_type' : group

export const trackGroupValueChange = (params: {
  group: TaxonomyGroup
  slug: string
  selected: boolean
  resultCount: number
  view?: AnalyticsView
}) => {
  const { group, slug, selected, resultCount, view } = params

  if (group === 'dishType') {
    analytics.track('browse_dish_type_toggled', { dish_type: slug, selected, result_count: resultCount, view })
    return
  }

  const event = selected ? 'browse_filter_applied' : 'browse_filter_removed'
  analytics.track(event, {
    filter_group: toAnalyticsFilterGroup(group),
    filter_value: slug,
    result_count: resultCount,
    view,
  })
}

export const filterStateKey = (state: BrowseFilterState): string =>
  activeFilters(state)
    .map((filter) => {
      if (filter.kind === 'favourite') return 'favourite'
      if (filter.kind === 'chip') return `${filter.group}:${filter.slug}`

      return `${filter.kind}:${filter.slug}`
    })
    .sort()
    .join('|')
