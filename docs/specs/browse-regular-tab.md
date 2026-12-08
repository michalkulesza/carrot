# Browse as a regular tab (drop the iOS search-tab layout)

## Problem
The mobile tab bar uses the iOS 26 search-tab layout: Browse is a `NativeTabs.Trigger` with
`role="search"`, so iOS shows it as a separate "Search" button with the search field docked in the
tab bar at the bottom. The user wants the regular tab bar back, with Browse as a normal tab.

## Scope
- `apps/mobile/app/(tabs)/_layout.tsx`: Browse becomes a regular trigger (no `role="search"`),
  with an icon and the existing `nav.browse` label ("Browse" / translated), placed second:
  Home, Browse, Meal Plan, Shopping, Settings. Gated (no household) layout unchanged.
- `apps/mobile/src/screens/BrowseScreen/useBrowseHeader.tsx`: the search field moves into the Browse
  screen's navigation bar, stacked under the title (`placement: 'stacked'`), always visible
  (`hideWhenScrolling: false`). Search behaviour (literal + semantic) is unchanged.
- Clean up references to the search-tab layout (e.g. `docs/specs/recipe-taxonomy-and-browse.md`).

## Out of scope
- No change to Browse content, filters, view toggle or Home's "See all" deep links (`/(tabs)/browse`).
- No new strings: `nav.browse` and `recipes.searchPlaceholder` already exist in all 7 locales.

## Acceptance
- Tab bar shows five regular tabs with icons; no separate search button at the bottom.
- Browse screen shows the title, the view toggle, and a search field under the title.
- The floating filter bar and list resting offset line up under the taller header.
- `pnpm` typecheck/lint for apps/mobile pass.
