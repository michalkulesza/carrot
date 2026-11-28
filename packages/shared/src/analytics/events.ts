export type AnalyticsView = 'list' | 'grid'

export type AnalyticsFilterGroup =
  | 'diet'
  | 'protein'
  | 'carb'
  | 'cuisine'
  | 'method'
  | 'meal'
  | 'time'
  | 'dish_type'
  | 'favourite'

export interface BrowseFilterChangeProps {
  filter_group: AnalyticsFilterGroup
  filter_value: string
  result_count?: number
  view?: AnalyticsView
}

export interface AnalyticsEvents {
  sign_up_completed: { sign_up_method: 'email' | 'google' }
  browse_filter_applied: BrowseFilterChangeProps
  browse_filter_removed: BrowseFilterChangeProps
  browse_dish_type_toggled: { dish_type: string; selected: boolean; result_count?: number; view?: AnalyticsView }
  browse_favourites_toggled: { selected: boolean; result_count?: number }
  browse_filters_sheet_applied: { active_filter_count: number; result_count?: number }
  browse_filters_cleared: { active_filter_count: number; source: 'count_line' | 'empty_state' | 'filters_sheet' }
  browse_empty_state_shown: { active_filter_count: number }
  browse_most_restrictive_removed: { filter_group: AnalyticsFilterGroup; filter_value: string; result_count?: number }
  browse_view_toggled: { view: AnalyticsView }
  browse_sort_changed: { sort: string }
  browse_searched: { query_length: number; literal_count?: number; semantic_count?: number }
  dish_type_thumbnail_changed: { dish_type: string }
}

export type AnalyticsEventName = keyof AnalyticsEvents

export interface AnalyticsProfile {
  language?: string
  platform?: string
  household_member?: boolean
}
