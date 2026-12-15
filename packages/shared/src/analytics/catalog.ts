// Not named events.ts: ad blockers block "/analytics/events" URLs in the Vite dev server.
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
  sign_up_completed: { sign_up_method: 'email' | 'google' | 'apple' }
  browse_filter_applied: BrowseFilterChangeProps
  browse_filter_removed: BrowseFilterChangeProps
  browse_dish_type_toggled: { dish_type: string; selected: boolean; result_count?: number; view?: AnalyticsView }
  browse_favourites_toggled: { selected: boolean; result_count?: number }
  browse_filters_cleared: { active_filter_count: number; source: 'count_line' | 'empty_state' | 'filter_card' | 'chip_row' }
  browse_empty_state_shown: { active_filter_count: number }
  browse_most_restrictive_removed: { filter_group: AnalyticsFilterGroup; filter_value: string; result_count?: number }
  browse_suggested_filter_removed: { filter_group: AnalyticsFilterGroup; filter_value: string; result_count?: number }
  browse_ai_asked_from_empty_state: { active_filter_count: number }
  browse_view_toggled: { view: AnalyticsView }
  browse_sort_changed: { sort: string; source?: 'sort_filter_card' | 'table_header' }
  browse_searched: { query_length: number; literal_count?: number; semantic_count?: number }
  search_result_opened: { kind: 'match' | 'carrot_ai'; position: number }
  dish_type_thumbnail_changed: { dish_type: string }
  allergen_swap_opened: Record<string, never>
  allergen_substitute_applied: { auto: boolean }
  allergen_substitute_restored: Record<string, never>
  allergen_substitute_failed: { reason: 'error' | 'none' }
  allergen_checking_seen: { scope: 'recipe' | 'line' }
  theme_changed: { theme: 'light' | 'dark' | 'auto' }
  units_changed: { units: 'metric' | 'us' }
  household_switched: { source: 'sidebar' | 'settings' }
  sidebar_timer_opened: { origin: 'view' | 'cook' }
  recipe_preview_opened: { view: AnalyticsView }
  recipe_preview_action: { action: 'plan' | 'add_to_list' | 'cook' | 'open_full' }
  recipe_menu_action: { action: 'plan' | 'add_to_list' | 'select' | 'edit' | 'duplicate' | 'move_household' | 'share_link' | 'delete' }
  recipe_bulk_action: { action: 'plan' | 'add_to_list' | 'move_household' | 'delete'; count: number }
  add_recipe_started: { kind: 'url' | 'text' | 'photo' | 'blank' }
  tonight_cook_started: Record<string, never>
  get_app_shown: Record<string, never>
  get_app_store_clicked: Record<string, never>
  get_app_continued_in_browser: Record<string, never>
}

export type AnalyticsEventName = keyof AnalyticsEvents

export interface AnalyticsProfile {
  language?: string
  platform?: string
  household_member?: boolean
}
