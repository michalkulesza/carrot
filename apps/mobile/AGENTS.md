# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v56.0.0/ before writing any code.

## Bottom sheets

- Every bottom card/sheet uses `AppSheet` from `src/components/ui/sheet.tsx` (a wrapper around `@gorhom/bottom-sheet`'s `BottomSheetModal`). It gives the floating-card look: detached, 8px inset from the left, right and bottom edges, corners concentric with the screen (iOS 26+ via `modules/screen-corners`, else 36), hairline ring, soft shadow that fades as it closes, shared backdrop, handle and pan-down-to-close. Do not build a bespoke React Native `Modal` bottom sheet, use `BottomSheetModal` directly, or pass per-sheet background, handle or backdrop styles.
- List/select sheets (related recipes, meal-plan dishes, anything with search + checkbox rows + chips) are built on `SelectionDrawer` from `src/components/SelectionDrawer`; don't hand-roll a new picker sheet. It owns present/dismiss, the header, search, chips and the virtualised sectioned list; pass `sections`, `renderItem` (use `SelectionRow`) and optional `listHeader` (`CreateRow`/`QuickAddRow`).
- Taxonomy sheets are plain `AppSheet`s, not `SelectionDrawer`s: the Browse per-group sheet (`GroupSheet`) lays options out with `TaxonomyOptions` (tiles, ladder, chips or checklist per group), while the recipe tag editor uses `TaxonomyChipGroup` chips, all from `src/components/taxonomy`. There is no "Create tag" row: tags are the fixed taxonomy slugs. Present them with `usePresentableSheet` so a double tap can't present twice. `usePresentableSheet` keeps the sheet mounted hidden (index -1) and opens it by sliding, so the first tap always opens it. The Browse `GroupSheet` keeps taps in a local draft and applies them to the screen only when it closes: don't wire sheet taps straight to the Browse filters, because the list rebuild holds up the next tap.
- Pad the bottom of a sheet's content with `useSheetBottomPadding` from `src/components/ui`, not with `insets.bottom`: the sheet already floats above the screen edge, so the inset would be counted twice.
- Do not add close, done, or cancel buttons solely to dismiss a bottom sheet. A sheet must close by tapping the backdrop or pulling it down. Keep action buttons only when they perform a real domain action. The Browse group sheet's footer "Show N recipes" is a user-approved exception: it dismisses the sheet but carries the live result count.

## Full-screen cooking UI

- Respect top and bottom safe-area insets, and use `useResolvedColorScheme()` so screens follow Carrot's Appearance preference rather than only the device trait.
- Timer displays based on timestamps must trigger a one-second render tick while running.
- When step typography is auto-fitted, measure it before revealing the new step; fade out, fit while hidden, then fade in to avoid visible reflow.

## Dark mode

- Treat `ColorSchemeProvider` as the single source of truth. Read the effective theme with `useResolvedColorScheme()` whenever code needs an explicit `light` or `dark` value, including native-module props and manually selected colors.
- Keep the persisted preference as `light | dark | system`. Apply `system` to React Native with `Appearance.setColorScheme('unspecified')`; never pass `null` or cache a second copy of the system color scheme.
- Use the shared `HeaderTitle` for custom native-stack titles. Set `headerTintColor` and `headerTitleStyle` from `useResolvedColorScheme()` in the owning stack layout so every nested screen, including back controls, inherits the correct color. Do not use `PlatformColor('label')` as a per-screen header override.
- iOS screen content may use semantic `PlatformColor`/`DynamicColorIOS` values because the provider synchronizes the native Appearance override. Code that branches on the theme must still use `useResolvedColorScheme()`.
- Keep app content covered until the persisted appearance preference has loaded and the native colors have updated. Splash and post-splash surfaces must be opaque so an unthemed light frame cannot show through.
- Preserve `userInterfaceStyle: 'automatic'` and the `expo-system-ui` dependency so automatic appearance works in native builds.

## Buttons

- All buttons (in-app and header bar) use the custom `FrostedSurface` from `src/components/ui` (medium frost: BlurView intensity 45 + 70% `frostFill` tint), via `IconButton`/`FilterPill`. Do not use native Liquid Glass (`expo-glass-effect`) or native header bar button items; header items are `type: 'custom'` with `hidesSharedBackground`. The native tab bar stays native.
- Header buttons are frosted `IconButton` circles everywhere (`type: 'custom'` header items with `hidesSharedBackground`); Cancel is a frosted pill and Save an orange `primary` pill. The frosted header BAR (iOS 26 scroll-edge blur via `ScrollEdgeEffectAnchor`/`useEdgeEffectHeader`) is only for Home, Meal Plan, Shopping, Settings (+ its sub-screens) and Browse; the root stack's `screenOptions` set `scrollEdgeEffects: { top: 'hidden' }` so every pushed screen (Recipe Detail, New Recipe, WebView import, household, …) never draws it, and each tab stack layout sets `{ top: 'automatic' }`. Don't set it per screen via `setOptions` — it applies too late. react-native-screens only applies stack-level `scrollEdgeEffects` to a scroll view that already exists in the screen's first-subview chain, so a scroll view that mounts after loading (e.g. Recipe Detail's `RecipePage`, and New Recipe's `EditView`) must be wrapped in `HiddenTopEdgeEffect` (`src/components/HiddenTopEdgeEffect.tsx`, a `ScrollViewMarker` from `react-native-screens/experimental`).

## Navigation

- Reuse the app's standard transparent back control: a `Feather` `chevron-left` (24px) with the localized “Back” label, as in `useNewRecipeHeader`. Do not introduce a bespoke floating, frosted, or pill-shaped back button unless that pattern has been adopted app-wide.

## Share extension

The iOS Share Extension is a native SwiftUI target in `targets/share/`, generated by
`@bacons/apple-targets` on every prebuild (not `expo-sharing`, which is kept only for
`Sharing.shareAsync`). Keep its bundle ID `com.kulesza.carrot.ShareExtension`, App Group
`group.com.kulesza.carrot` and keychain group `com.kulesza.carrot.shared` aligned with the
identifiers registered in Apple Developer. The dev app variant uses `com.kulesza.carrot.dev.ShareExtension`,
`group.com.kulesza.carrot.dev` and `com.kulesza.carrot.dev.shared`; Swift and JS derive these from the host
bundle ID at runtime. Spec: `docs/specs/completed/share-extension-card.md`.

## Dev app variant

`APP_VARIANT=development` (set by the `development` EAS profile and the `ios` script) makes
`app.config.js` produce the separate "Carrot Dev" app (`com.kulesza.carrot.dev`, scheme `carrot-dev`).
Read the bundle ID at runtime via `src/utils/appIdentity.ts`, not `Constants.expoConfig`.
Spec: `docs/specs/completed/ios-dev-app-variant.md`.
