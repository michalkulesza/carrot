# Mixpanel analytics (Quick Start + Browse filters)

Status: in progress

Follows Mixpanel's setup skill (`skill.md` / `reference.md` from `cdn-mxpnl-com/libs/mixpanel-skill`), Quick Start mode, extended with the Browse filter events.

## Decisions

| Question | Answer |
|---|---|
| Mode | Quick Start + Browse filter events |
| Platforms | iOS app (Expo / React Native), web (React + Vite), FastAPI worker (server-side) |
| CDP / warehouse | None (pre-flight scan found no Segment / RudderStack / other analytics) |
| EU / CA users | **Yes.** Opt-in consent: nothing is sent before the user opts in. Mixpanel **EU data residency** |
| Value Moment | `recipe_imported`: an AI import finishes successfully |
| Identity | `distinct_id` = our user UUID on every surface. Never the email |

## Mixpanel projects (user action)

- **What to create:** two projects, **Carrot Dev** and **Carrot Prod**.
- **Settings for both:**
  - Data residency set to **EU**. This can only be chosen when the project is created.
  - Timezone set to **Europe/Warsaw**.
  - Simplified ID Merge left on (the default since April 2024). Check this in Project Settings → Identity Management before any event is sent.
- **Tokens:**
  - Local and dev builds use the Dev token. Production web, App Store builds and the production worker use the Prod token.
  - Variables: `EXPO_PUBLIC_MIXPANEL_TOKEN` (mobile `.env` and EAS env), `VITE_MIXPANEL_TOKEN` (web, a Docker build arg in `deploy-web.yml`), and `MIXPANEL_TOKEN` (API `.env` and `/opt/carrot/.env` on the VPS).
  - A missing token means analytics is a no-op. It never crashes.
- **Endpoint:** every client and the server send to `api-eu.mixpanel.com`.

## Consent

- **Storage:** a new user preference, `analytics_consent: boolean | null`.
  - It sits in `UserPreferences`, with the same pattern as the other preferences.
  - `null` means the user hasn't been asked. It's stored server-side, so the worker can check it too.
- **Clients start opted out.** Mobile uses `optOutTrackingDefault: true`; web uses `opt_out_tracking_by_default: true`.
  - They call `optInTracking()` only once `analytics_consent === true`.
  - They call `optOutTracking()` when consent is false or withdrawn.
  - Before opt-in, no request may go to Mixpanel. Check this in the network inspector.
- **Prompt:** one prompt after login while consent is `null`.
  - Mobile uses `Alert.alert` with "Allow" / "Not now" (native-first). Web uses a small banner.
  - "Not now" stores `false`, and the user is never re-prompted. They can change it in Settings.
- **Settings:** a "Share anonymous usage data" switch in Settings on mobile and web.
- **Server:** the worker sends `recipe_imported` only when the importing user's `analytics_consent` is true.
- **Data minimisation:**
  - No email, name or free text in events or profiles.
  - Search sends only `query_length`.
  - The profile gets only `language`, `platform` and `household_member` (boolean).

## Architecture

- **Shared module (`packages/shared/src/analytics/`):**
  - `events.ts`: the typed event catalog, mapping each event name to its property type. Event names are literal constants and are never built at runtime.
  - `analytics.ts`: a facade over an adapter: `track(event, props)`, `identify(userId)`, `reset()`, `setConsent(granted)`, `setProfile(props)`.
  - Mobile and web each register an adapter. Calls are no-ops until an adapter exists and consent is granted.
  - Omit properties that have no value. Never send `null` or `""`. Numbers are sent as numbers.
- **Mobile:** `mixpanel-react-native`, initialised once in the root layout with the EU `serverURL` and opted out by default.
  - Super property: `platform: 'ios'` (or `'android'`), plus `app_version`.
- **Web:** `mixpanel-browser` (npm), initialised in `main.tsx` with `api_host: 'https://api-eu.mixpanel.com'` and opted out by default.
  - Super property: `platform: 'web'`.
- **Server:** the Python `mixpanel` package with an EU `Consumer` (`api_host='api-eu.mixpanel.com'`), in a small `api/services/analytics.py`.
  - Events use `$insert_id` = the import job id, so retries never double count.
  - Failures are logged, never raised.

## Identity (all clients)

- **Login, signup and app re-open with a session:** `identify(user.id)`, then `setProfile({...})`. This goes in `AuthContext.tsx` on mobile and web.
- **Logout:** `reset()`, also in `AuthContext`.
- **Signup order:** the account is created on the API, then `identify`, then the profile set, then `track('sign_up_completed')`.
- **Edge cases to QA:**
  - one user on several devices (iOS and web);
  - household switching, which doesn't change identity: the user stays the same and `household_member` updates;
  - a shared device with logout and a different login.

## Events

| Event | Fires | Properties |
|---|---|---|
| `sign_up_completed` | client, after signup verification succeeds (email code, Google) | `sign_up_method`: `email` \| `google`; `platform` (super) |
| `recipe_imported` (Value Moment) | **server**, when an import job completes successfully | `source_type`: `website` \| `instagram` \| `tiktok` \| `other`; `entry_point`: `app` \| `share_extension` \| `web`; `duration_seconds` (number); `used_residential_proxy` (boolean); `has_nutrition` (boolean) |
| `browse_filter_applied` | a chip, segment or pill selects a value (group sheets, Time sheet) | `filter_group`: `diet` \| `protein` \| `carb` \| `cuisine` \| `method` \| `meal` \| `time`; `filter_value` (slug); `result_count`; `view`: `list` \| `grid` |
| `browse_filter_removed` | a value is deselected or its pill's ✕ is tapped | `filter_group`, `filter_value`, `result_count`, `view` |
| `browse_dish_type_toggled` | a dish-type tile or slim pill is tapped | `dish_type`, `selected` (boolean), `result_count`, `view` |
| `browse_favourites_toggled` | the Favourites pill | `selected` (boolean), `result_count` |
| `browse_filters_sheet_applied` | "Show N recipes" in the Filters sheet | `active_filter_count`, `result_count` |
| `browse_filters_cleared` | Clear all (count line or empty state) or Reset-and-apply | `active_filter_count` (before clearing), `source`: `count_line` \| `empty_state` \| `filters_sheet` |
| `browse_empty_state_shown` | the empty state appears because of filters (once per filter state) | `active_filter_count` |
| `browse_most_restrictive_removed` | the "Remove ‹filter›" button in the empty state | `filter_group`, `filter_value`, `result_count` |
| `browse_view_toggled` | the list/grid toggle | `view` (new value) |
| `browse_sort_changed` | the sort menu | `sort` (sort mode id) |
| `browse_searched` | a search query settles (debounced 800 ms, once per distinct query) | `query_length`, `literal_count`, `semantic_count` |
| `dish_type_thumbnail_changed` | a recipe is picked in the thumbnail picker | `dish_type` |

**Repeat taps:** filter events fire from the same handlers as the state change, after it. A tap that doesn't change state (e.g. a disabled chip) sends nothing. Empty-state and search events are de-duplicated as described in the table.

## Verification (Live View, Dev project)

1. Before consent, the network inspector shows no requests to `api-eu.mixpanel.com`.
2. After "Allow", `sign_up_completed` appears with the right `distinct_id` = user id.
3. `recipe_imported` arrives from the worker for the same `distinct_id`.
4. The Browse filter events appear with their properties.
5. After logout and logging in as another user, events attach to the second user.

## Tests

- **Shared (vitest):** the facade is a no-op without an adapter or consent; it drops `undefined`, `null` and `''` properties; there are compile-time checks on the event catalog.
- **API (pytest):** `recipe_imported` is sent only with consent; it carries `$insert_id`; Mixpanel failures are swallowed; consent preference round-trip.

## Out of scope (next steps)

- **More tracking:** a wider tracking plan, e.g. Cook Mode, meal plan, shopping list and onboarding funnel.
- **Governance:** Lexicon descriptions, Data Standards and Event Approval.
- **Data platform:** a warehouse or CDP.
- **Android:** the iOS-only features don't apply; events work the same once Android ships.

## Implementation notes and deviations

- **Early events are buffered, not dropped.** The facade holds up to 50 events in memory while consent is still unknown and flushes them (after `identify` and the profile) on opt-in. Nothing reaches Mixpanel before consent. This is what lets `sign_up_completed` appear after "Allow", since signup happens before the prompt. Denying clears the buffer; `reset()` on logout restarts the consent state.
- **Google signup detection.** `POST /api/auth/google` now returns `is_new_user` so clients can fire `sign_up_completed` only for new accounts.
- **`entry_point`.** New nullable `import_jobs.entry_point` column plus optional `entry_point` on `ImportJobCreate` (`app` | `share_extension` | `web`). Mobile sends `app`, the share extension route sends `share_extension`, web sends `web`. Jobs created by older clients omit the property.
- **`filter_group` values.** Widened with `dish_type` and `favourite`, because "most restrictive filter" can be a dish type or Favourites.
- **Server events.** `recipe_imported` is not sent for linked child imports (jobs with a parent recipe). `duration_seconds` runs from the job's first start to completion. `used_residential_proxy` is true when the residential fallback ran. `has_nutrition` is `nutrition_status != "unknown"`.
- **Web.** No tiles, thumbnail picker or view toggle, so `dish_type_thumbnail_changed`, `browse_dish_type_toggled` tiles, `browse_view_toggled` and the filters sheet events are mobile-only. `browse_sort_changed` fires from the table column headers (`<field>_<dir>`). Web uses `localStorage` persistence (no cookies).
- **Group pill "clear" on mobile** sends one `browse_filter_removed` per removed value.
- **Mobile needs a new dev build** (`mixpanel-react-native` has native code).
