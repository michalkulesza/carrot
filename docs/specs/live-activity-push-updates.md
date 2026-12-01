# Live Activity push updates for timers

## Problem

A Live Activity can't run code while the app is suspended. With several timers running, only the first
to finish flips to "Done" (via the activity's `staleDate`); the others freeze at 0:00 until the app opens.

## Acceptance

With 3 timers ending at different times and the app suspended, each row flips to "Done" within a few
seconds of its end time, and the activity ends once all are done. Android is out of scope.

## How "Done" is represented (no ContentState schema change)

`TimerAttributes.ContentState` stays `{timers, moreFormat, doneLabel}`. A timer is done when
`status == "running"` and `endDate <= now` (`TimerItem.isDone(at:)`), evaluated at render time. Any
content update that arrives after a timer's end therefore renders it as Done. To make each push a real
content change, the backend sets a done timer's `remainingSeconds` to `0` (unused for running timers in
the UI) and blanks its `notificationTitle/Body/Payload` (a done timer can't be resumed, and this saves
payload bytes).

### Ordering (shared by Swift `sorted(at:)` and the backend)

1. running, not done — by `endDate` ascending
2. paused — original relative order
3. done — by `endDate` ascending

Done rows go last so the 2 visible lock-screen rows always show the timers still counting down.

### Wire format

Swift's default `JSONEncoder`/`JSONDecoder` (used by ActivityKit for push `content-state`) encodes
`Date` as a Double of seconds since 2001-01-01 UTC (Apple reference date, unix − 978307200). A `nil`
`endDate` is omitted. The contract test in `services/api/tests/test_live_activity.py` parses the
`TimerItem` / `ContentState` property lists out of
`apps/mobile/modules/timer-live-activity/ios/TimerShared.swift` and asserts the backend's pydantic model
and builder output use exactly those keys and JSON types.

## App (iOS)

- `Activity.request(..., pushType: .token)`. For every activity (new, and existing ones found at module
  creation) observe `pushTokenUpdates` (hex-encode, store the latest in App Group defaults
  `live-activity-push-token`, then re-upload the schedule) and `activityStateUpdates` (`.ended` /
  `.dismissed` → DELETE the schedule).
- The native layer, not JS, talks to the backend (`LiveActivityScheduleClient` in `TimerShared.swift`),
  so the app sync path and the Live Activity button intents share one code path and the JSON is the
  Swift encoding of `ContentState` itself.
  - JS calls `configureSchedule(apiBaseUrl, installationId)` once (installation id = the push
    registration id from `usePushRegistration`); native stores both in App Group defaults.
  - Auth: bearer token read from the shared keychain item `pk_shared_auth_token` (same layout as the
    share extension's `SharedKeychain`). The JS writer stores it with `AFTER_FIRST_UNLOCK` so it is
    readable while the phone is locked (lock-screen buttons). Existing installs are migrated because
    `AuthContext` rewrites the item at every launch.
  - A serial actor coalesces uploads (latest state wins), so rapid taps never send out-of-order requests.
- Upload triggers: every `sync` (start, pause, resume, cancel from the app), push-token change, and the
  `PauseTimerIntent` / `ResumeTimerIntent` / `CancelTimerIntent` buttons (they run in the app process,
  launched in background). Ending the activity (`endAll`, last timer cancelled) → DELETE.
- If an upload fails (offline, no token, killed mid-request) the schedule stays as last uploaded until
  the app next opens and syncs. Worst case: a timer paused from the lock screen is shown as Done at its
  old end time. Accepted.

## Backend

### Table `live_activity_schedules`

| column | type |
| --- | --- |
| id | uuid pk |
| user_id | uuid fk users (cascade) |
| installation_id | varchar(255) |
| activity_token | varchar |
| timer_id | varchar(255) |
| end_at | timestamp (naive UTC, like the rest of the schema) |
| content_state | JSON — the full ContentState snapshot as uploaded (same on every row of an installation) |
| sent_at | timestamp null |
| created_at | timestamp |

Unique `(user_id, installation_id, timer_id)`; index on `end_at` where `sent_at IS NULL`.
One row per **running** timer whose `end_at > now` at upload time. Paused and done timers live only in
the snapshot.

### Routes (authenticated, `routes/live_activity.py`, mounted at `/api`)

- `PUT /api/live-activity` body `{installation_id, activity_token, content_state}` → 204. Validates
  `content_state` (≤ 6 timers, field lengths), deletes the installation's rows and inserts the new ones
  in one transaction. Idempotent.
- `DELETE /api/live-activity?installation_id=…` → 204, idempotent.

### Worker loop (`services/live_activity.py`, added to `import_worker.run()` next to `_push_loop`)

Every 1 s: select due rows (`sent_at IS NULL AND end_at <= utcnow`) `FOR UPDATE SKIP LOCKED`, group by
`(user_id, installation_id)`. For each group build the state from the snapshot at `now`:

- mark every timer with `endDate <= now` done, re-sort;
- if no running-not-done and no paused timers remain → `event: "end"` with
  `dismissal-date = now + 15 min` (and the final content-state); otherwise `event: "update"` with
  `stale-date` = next future end (so the local stale flip still works if a later push is lost).

Payload `{"aps": {"timestamp": <unix now>, "event", "content-state", "stale-date"|"dismissal-date"}}`,
headers `apns-push-type: liveactivity`, `apns-topic: <bundle id>.push-type.liveactivity`,
`apns-priority: 10`, `apns-expiration: now + 8 h` (a phone that was offline still gets the latest state;
state is computed from the clock, so a late update is still correct).

Payload cap 4096 bytes: if the encoded payload is too large, drop done timers from the end, then the
last timers, until it fits (the app already caps at 6 timers).

Results: `SENT` → `sent_at = now` on the group's due rows. `DEAD_TOKEN` → delete all of that
installation's rows. `FAILED` → leave unsent to retry next tick, unless `end_at` is more than 2 minutes
old, then mark sent.

## Open follow-ups

- Logging out doesn't delete the server schedule; leftover rows push to an ended activity once and are
  pruned by APNs dead-token handling.
