# App icon quick actions (long-press shortcuts)

## Problem

Long-pressing the Carrot icon on the Home Screen (iOS) or in the launcher / app drawer (Android)
shows only the system defaults. Users want to jump straight to the Meal plan or the Shopping list.

## Scope

- iOS Home Screen quick actions and Android app shortcuts, both provided by
  [`expo-quick-actions`](https://github.com/EvanBacon/expo-quick-actions).
- Two actions, in this order:
  1. **Shopping list**: opens `/(tabs)/shopping`. iOS icon: SF Symbol `cart`.
  2. **Meal plan**: opens `/(tabs)/meal-plan`. iOS icon: SF Symbol `calendar`.
- Android icons: PNG glyphs in `apps/mobile/assets/shortcuts/`, wired through the plugin's
  `androidIcons` option.
- Not in scope: widgets, more actions (for example "Add recipe"), pinned shortcuts.

## Behaviour

- The actions are **dynamic**: JS sets them at runtime with `QuickActions.setItems`, with titles
  from i18next (`quickActions.shoppingList` and `quickActions.mealPlan` in all 7 locales). This
  means no native string catalogs are needed, and the titles follow the in-app language.
- They are published only when a user is signed in and has a household (the tabs are not gated).
  When the user signs out or has no household, they are cleared (`setItems([])`). When the
  language changes, they are published again.
- Tapping an action:
  - on a cold start, the action that launched the app is read once, after auth has loaded;
  - while the app is running, it comes through the listener.
  - Navigation uses `router.navigate` (not `push`), so it switches tabs instead of stacking
    screens.
  - If auth is still loading, the action waits until auth has loaded. If there is no signed-in,
    non-gated user, it is dropped and the normal auth redirects apply.
- Repeated or rapid taps: `navigate` to the current tab does nothing. The cold-start initial
  action is handled at most once (ref guard), so a later re-render cannot replay it.

## Implementation

- `apps/mobile/package.json`: add `expo-quick-actions`, using the version `npx expo install` picks.
- `apps/mobile/app.json`: add the plugin entry `["expo-quick-actions", { "androidIcons": { ... } }]`.
- `apps/mobile/src/hooks/useAppQuickActions.ts`: sets and clears the items and routes actions.
  Called from `RootLayoutNav` in `apps/mobile/app/_layout.tsx`.
- Locale keys go in `packages/shared/src/locales/{en,pl,de,fr,es,it,pt}.json`.

## Release note

This is a native change: you need a new dev build or store build (prebuild plus a native rebuild).
An OTA/JS update alone will not show the actions.
