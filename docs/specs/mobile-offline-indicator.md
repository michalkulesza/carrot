# Mobile "Working offline" indicator

## Problem

The mobile app keeps working without a connection: the React Query cache is persisted to disk. But
nothing tells the user that they are offline, so stale data and failed saves look like bugs.
Neither app has an app-wide offline indicator today. Web only has an inline hint in recipe search
on `web-redesign`, so this spec covers mobile only.

## Scope

- Mobile (`apps/mobile`) only. Web is out of scope.
- A floating red pill, shown app-wide while the device is offline.
- Out of scope: pausing queries or mutations while offline (React Query `onlineManager`), offline
  mutation queues, and per-screen offline states.

## Behaviour

- **Detection:** `expo-network` `useNetworkState()`. The device is offline when
  `isConnected === false` or `isInternetReachable === false`. When a value is `undefined`
  (unknown, for example during startup), the pill is not shown.
- **Debounce:** the pill appears only after the device has been offline for 1 s, so brief network
  drops don't make it flicker. It hides at once when the connection comes back.
- **Placement:** fixed at the top centre, just below the safe-area top inset (`insets.top + 4`),
  above every screen in the root Stack. Native modals and form sheets may cover it; that is
  acceptable.
- **Look:** a compact pill with fully rounded corners. The background is the theme's red
  (`paletteTones.error`, light/dark tone by scheme). The text is white and semibold, at the
  `typography.pillMedium` (or similar) size. On the left is the SF Symbol `wifi.slash`, about 13 pt.
  The pill has a subtle shadow like the existing `ScreenToast`.
- **Text:** `offline.indicator` = "Working offline", in all 7 locales.
- **Interaction:** none. `pointerEvents="none"`, so header buttons under the pill stay tappable.
  Repeated taps are therefore not a concern.
- **Motion:** it slides in from the top and fades in, then reverses on the way out. It uses the
  theme motion helpers (for example `cardEnterFromTop` / `cardExitToTop`), and fades only when
  Reduce Motion is on (via `useMotion` or `useReducedMotion`).
- **Accessibility:** when it appears, it calls
  `AccessibilityInfo.announceForAccessibility(t('offline.indicator'))`. It uses
  `accessibilityRole="alert"` and `accessibilityLiveRegion="polite"`.

## Implementation

- Add `expo-network` with `npx expo install expo-network` (run in `apps/mobile`). It is a native
  module, so a new dev build is needed. That build is already required for `expo-quick-actions`.
- `apps/mobile/src/hooks/useIsOffline.ts`: wraps `useNetworkState` and applies the 1 s debounce.
  It returns a boolean.
- `apps/mobile/src/components/OfflineIndicator.tsx`: an absolutely positioned overlay that renders
  `null` when the device is online.
- `apps/mobile/app/_layout.tsx`: render `<OfflineIndicator />` once in `RootLayoutNav`, after the
  `<Stack>` and inside the `ThemeProvider`.
- Locales: add `offline.indicator` to all 7 files in `packages/shared/src/locales/`.

## Verification

- `pnpm --filter mobile exec tsc --noEmit` (or the repo's mobile typecheck script) passes.
- Manual check, which needs a dev build: turn on Airplane mode, and after about 1 s the pill
  appears at the top; turn it off and the pill disappears.
