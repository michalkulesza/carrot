# Mobile offline mode

Status: **plan, waiting for decisions.** Look for every `DECISION NEEDED` (D1–D25, except D25 which is decided). They are all
listed again, with a recommended answer each, in [Open decisions](#open-decisions) at the end.

This spec includes [mobile-offline-indicator.md](mobile-offline-indicator.md), the "Working offline"
pill that is already built but not committed. That spec still describes the pill. This one covers
everything else.

## Goal

The mobile app should work offline the same way it works online. In practice:

- Every screen that has been opened before shows its last known data, even after a cold start with
  no connection.
- Every write the user can make offline shows its result right away (an optimistic update). The
  write is saved to a durable queue, called the **outbox**, that survives killing and restarting
  the app. When the connection comes back, the queued writes are sent to the server in order.
- Imports made offline (URL, text, photo, share extension, quick action) are scheduled and start
  on their own once the app is online again.
- The outbox removes duplicates and merges redundant entries (tick/untick, add then delete,
  importing the same URL twice).
- Replaying a write is always safe. A request sent twice does nothing extra, because every write
  is idempotent.
- The few actions that really need the server are shown as needing a connection. They do not fail
  with the generic "Unable to connect to the server…" error.

Out of scope: the web app. Shared hooks must keep working on web exactly as they do today (see
[Web](#web-and-shared-code)). Real-time collaborative merging (CRDTs) is also out of scope.

## Current state (what the code does today)

| Area | Today | Gap |
| --- | --- | --- |
| Query cache | Persisted per account by `SessionQueryProvider` + AsyncStorage (wired in `apps/mobile/app/_layout.tsx`). `maxAge` and `gcTime` are 24 h. Buster `'1'` plus the account id, so another account never reads it. | After 24 h offline, the whole cache is thrown away. |
| Connectivity | `expo-network` is used only by the new pill (`useIsOffline`). React Query's `onlineManager` is not wired. | Offline queries and mutations fire, wait up to 20 s each (`REQUEST_TIMEOUT_MS`), retry, then fail with `GENERIC_NETWORK_ERROR`. |
| Cold start offline | `AuthContext` calls `mobileClient.getMe()`. A network error throws (there is a `try/finally` but no `catch`), so `user` stays `null`. | **Fixed** (see [mobile-session-renewal.md](completed/mobile-session-renewal.md)): only a 401 signs out; otherwise the token is kept, the last known user (`auth:lastUser:v1`) is shown and the profile is retried with backoff and on foreground. |
| Mutations | Plain `useMutation` calls with optimistic `onMutate` and rollback in `onError`. `useShoppingList` has its own in-memory serial `enqueueWrite` chain and drops SSE snapshots while writes are pending. | An offline write rolls back after a timeout. Nothing is persisted. Everything is lost on restart. |
| Idempotency | Shopping items use client ids, and `POST /shopping-list` de-duplicates by id. Toggle sends an absolute `completed`. Import jobs carry `idempotency_key`. Meal-plan add de-duplicates by dish per date. Meal-plan delete returns 204 when the entry is missing. | Recipe create (`POST /recipes`) uses server ids, so a retry makes a duplicate. Favourite (`POST /recipes/{id}/favourite`) is a **toggle**, so a replay flips it back. Meal-plan add uses server ids, so an offline add followed by a move/delete has no id to point at. Shopping `PATCH /order` returns 422 unless the id set matches the server exactly. `DELETE /completed` deletes whatever is completed at the moment it runs. |
| Household scope | Every scoped endpoint resolves the household from `user.active_household_id` on the server (`routes/context.py`). Query keys (`['shopping-list']`, `['mealPlan', month]`, `['recipes']`) are **not** scoped by household. | A write queued in household A but replayed after a switch to B lands in B. |
| Live updates | One SSE hub (`/api/events`). It reconnects with exponential backoff and calls `onResubscribe`, which refetches meal plan and recipes. The shopping list gets a full snapshot. | While offline it keeps retrying with backoff. When the network comes back it may be mid-backoff and wait before reconnecting. |
| Imports | `enqueueImport` adds a placeholder job and then POSTs. Offline, `useAddRecipeActions` shows the `common.deviceOffline` alert and the import is lost. The share extension has its own durable queue (`PendingShareQueue.swift` → app group → `useDrainPendingShareImports`), drained on app foreground. | No offline scheduling inside the app. Photos are held only as in-memory base64. |
| Auth | Bearer JWT, 30-day lifetime (`BEARER_TOKEN_LIFETIME`), renewed in the background (see [mobile-session-renewal.md](completed/mobile-session-renewal.md)). Any 401 runs `handleUnauthorized`, which deletes the token and signs out; `SessionQueryProvider` then clears that account's cache. | A 401 during replay would wipe the cache. Nothing defines what happens to queued writes. |
| Client id | `X-Carrot-Client-Id` is created once per JS process (`createClientId` in `client.ts`). The edit lock and SSE self-echo use it. | After a restart the app is a "different client", so its own edit lock looks foreign. |

## Architecture

### Choosing the mechanism

> **DECISION NEEDED (D1): the offline mechanism.**
> - **A. React Query's own paused mutations.** Use `setMutationDefaults`, persist the mutation
>   cache through the persister, and call `resumePausedMutations`. *Pros:* little new code.
>   *Cons:* no coalescing or de-duplication. Mutation functions must be registered by key before
>   the cache is restored. Ordering across keys only works through `scope.id`. Paused mutations'
>   `onMutate` optimistic state is lost when a refetch overwrites the cache. Hard to inspect or
>   repair.
> - **B. Our own small outbox** (persisted, ordered queue, pure coalescing reducer, replay engine).
>   React Query stays the read cache, with `onlineManager` wired in. *Pros:* full control over
>   de-duplication, merging, dependencies, failure UI and testing. All of it is pure functions in
>   `packages/shared`. *Cons:* roughly 1–2 k lines of new code.
> - **C. A local-first database / sync engine** (WatermelonDB, PowerSync, Replicache, ElectricSQL).
>   *Pros:* the most complete offline support. *Cons:* rewrites the data layer and the backend
>   sync protocol, far too big.
>
> **Recommendation: B.**

### Pieces

```
packages/shared/src/offline/          (platform-agnostic, unit-tested with vitest)
  types.ts           OutboxOp union, OutboxEntry, OpStatus
  coalesce.ts        enqueue(queue, op) -> queue   (pure merging/dedupe rules below)
  apply.ts           applyPending(domain, serverData, queue) -> optimistic view (pure, idempotent)
  classify.ts        classifyError(err) -> 'retry' | 'auth' | 'drop-ok' | 'drop-failed' | 'conflict'
  replay.ts          createReplayEngine({ storage, transport, isOnline, onChange })
  importDedupe.ts    normalizeSourceUrl (TS port of the server helper), text fingerprint
  OutboxContext.ts   React context + hooks: useOutbox(), usePendingCount(), usePendingOps(domain)
apps/mobile/src/offline/
  storage.ts         durable outbox file (expo-file-system, atomic write)          (D3)
  files.ts           local blobs for queued photos (Paths.document/offline-blobs/)
  network.ts         wires expo-network -> onlineManager + replay engine
  requireOnline.ts   guard + toast for online-only actions
  OutboxProvider.tsx mounts engine per signed-in user
```

> **DECISION NEEDED (D2): should every queueable write go through the outbox, even online?**
> - **Yes, one code path.** Online, the outbox simply drains at once (no extra delay). Behaviour
>   is the same online and offline, offline bugs show up in everyday use, and tapping fast is
>   handled by coalescing.
> - **No, only when offline.** Two code paths, and the offline one is rarely tested.
>
> **Recommendation: yes, one path.**

### Outbox entry

```ts
interface OutboxEntry {
  id: string            // uuid v4; doubles as the request's idempotency key
  userId: string        // outbox is per user; never replay another user's ops
  householdId: string | null  // household active when the user acted (D6)
  op: OutboxOp          // discriminated union, e.g. { type: 'shopping.toggle', itemId, completed }
  entityKey: string     // e.g. 'shopping:<itemId>', 'recipe:<id>', 'import:<normalizedUrl>'
  dependsOn: string[]   // entity keys created by earlier ops (recipe created offline, ...)
  createdAt: string
  attempts: number
  status: 'pending' | 'inflight' | 'failed' | 'conflict'
  lastError?: { code: string; message: string; status?: number }
  blobPaths?: string[]  // local files owned by this op (queued photos)
}
```

### Lifecycle of a write

1. The UI calls a domain action, for example `shopping.toggle(id, completed)`.
2. **Synchronously:** `coalesce.enqueue` runs → the new queue is written to memory → the persisted
   file is scheduled (write-ahead; flushed within about 50 ms and again on `AppState` background).
   Then the optimistic view is updated with `setQueryData(applyPending(...))`. Because enqueueing
   is synchronous and coalescing is pure, rapid taps collapse on their own. No per-button
   debounce is needed.
3. The replay engine (single-flight, see [Ordering](#ordering)) picks the head entry if
   `onlineManager.isOnline()` is true, marks it `inflight`, and sends it with the
   `X-Carrot-Household-Id` (D6) and `Idempotency-Key: <entry.id>` headers.
4. On success: remove the entry, merge the server response into the cache, delete owned blobs.
   When the queue for a domain becomes empty, invalidate that domain once.
5. On failure, `classify` decides (see [Error handling](#error-handling-during-replay)).

### Keeping optimistic state through refetches ("rebase")

Server data that arrives through a refetch, an SSE snapshot or the cache restore is **never
written to the cache as-is while that domain has pending ops**. It is first passed through
`applyPending(domain, serverData, queue)`. Every apply function is idempotent: add is an upsert by
id, toggle sets a value, delete filters out. So applying it to data that already contains the
change does nothing. Concretely:

- Each domain's `queryFn` is wrapped: `queryFn: async () => applyPending('shopping', await api.listShoppingList(), outbox.snapshot())`.
- The SSE handlers do the same (this replaces the `pendingWriteCountRef` gate in `useShoppingList`).
- After the cache is restored at startup, each restored domain is re-applied once against the
  restored outbox. This covers a crash between the outbox write and the throttled cache persist.
- When an op fails permanently, it is removed and the domain is re-applied from the last server
  data. That *is* the rollback, so there is no more per-mutation `onError` rollback code.

### Ordering

- There is one FIFO per user. It is single-flight (one request at a time), which keeps cause and
  effect intact across domains. Example: create a recipe offline, then plan it for Tuesday.
- An entry in `failed` or `conflict` state does **not** block the whole queue. It blocks only later
  entries that share its `entityKey` or list it in `dependsOn`. Unrelated entries keep draining.
- Retries use exponential backoff (1 s → 2 → 4 … capped at 60 s), but only while online. Going
  online resets the backoff and drains at once.

### Connectivity

- `onlineManager.setEventListener` uses `Network.addNetworkStateListener`. "Offline" uses the same
  rule as the pill (`isConnected === false || isInternetReachable === false`; unknown counts as
  online). Queries then pause instead of failing, and the persisted data stays on screen.
- `focusManager` uses `AppState`. This replaces the hand-rolled refresh in `_layout.tsx` where
  practical.
- **The server can't be reached while the OS says it is online** (captive portal, API down, VPS
  restart). The replay engine treats network errors and timeouts as `retry`, so the queue simply
  waits.

> **DECISION NEEDED (D24): should "server unreachable" also show the pill?**
> - Show the same pill (or a "Can't reach Carrot" variant) after N consecutive network failures
>   or 10 s of failing requests.
> - Pill only for real device offline.
>
> **Recommendation: show a "Can't reach Carrot" variant after 3 consecutive network failures,
> and hide it on the first success.**

- SSE: while offline the live-event hub **closes the stream instead of retrying**. Going online
  reconnects at once with `attempt = 0`. The existing `onResubscribe` refetch, followed by the
  rebase, brings every domain up to date.

### Cold start offline (bug fix, phase 0)

- `AuthContext.init`: if `getMe()` fails with a **network** error (not a 401 or `null`), keep the
  stored token and restore the cached `AuthUser`. That means persisting the last `me` response
  (AsyncStorage key `auth:lastUser:v1`, cleared on logout). Retry `getMe` once the app is online.
- `AppStartupGate` already stops waiting on recipes after 3 s. With `onlineManager` wired, the
  query is paused rather than loading, so the reveal happens right away.

## Read side: cache retention, size, eviction

| Query | Offline | Notes |
| --- | --- | --- |
| `['recipes']` (full `RecipeOut[]`, components included) | Persisted | All recipe details work offline because the detail query is seeded from the list via `initialData`. |
| `['recipes','detail',scope,id]` | Persisted | Mostly redundant with the list. Keep, it's small. |
| `['recipes','mine']`, `['recipes','stats']` | Persisted | |
| `['mealPlan', month]`, `next`, `nextDay` | Persisted | Months the user hasn't visited are not available offline. D4 covers prefetching. |
| `['shopping-list']`, `buy-again` | Persisted | |
| `['households']`, `['members',id]`, `['household-members',id]`, `['invitations']`, `['preferences']`, `['importJobs']` | Persisted | |
| `['recipes','semantic-search',…]` | **Not persisted** (`shouldDehydrateQuery`) | Offline search falls back to a local search (D22). |
| `['allergen-recheck-status',…]`, `['signup-invitations',…]`, `['apple-sign-in-available']` | Not persisted | Polling pauses while offline. |
| Recipe images (`NetworkImage`, `expo-image` `memory-disk`) | Only images already viewed | See D5. |

> **DECISION NEEDED (D4): how long to keep the cache, and where to store it.**
> - Raise `maxAge` and `gcTime` from 24 h to **30 days** (the token lifetime). Bump
>   `QUERY_CACHE_BUSTER` whenever the shape changes, as today.
> - Storage: AsyncStorage keeps the whole cache under one key. That is fine on iOS but risky on
>   Android once it passes about 2 MB, because of the SQLite row/CursorWindow limit. The other
>   option is a file-based persister on `expo-file-system`.
> - Prefetch meal-plan months: current month ±1 on startup (online), so "next week" works offline.
>
> **Recommendation: 30 days. Keep AsyncStorage but log the dehydrated size to Sentry (as a
> breadcrumb or measurement). Switch to a file persister only if real caches go over about
> 1.5 MB. Prefetch current month ±1.**

> **DECISION NEEDED (D5): recipe images offline.**
> - Only images already seen (today's behaviour).
> - Prefetch every recipe's list thumbnail into the disk cache with `Image.prefetch(urls, 'disk')`,
>   on Wi-Fi only, after the recipe list loads. Leave step images alone.
>
> **Recommendation: prefetch thumbnails on Wi-Fi only, at tile size if the image URL supports
> sizing.**

Eviction: queries not used for 30 days drop out through `gcTime`. The outbox has no age-based
expiry (D18/D19 cover the user and auth cases). Blob files are deleted when their op succeeds or
is dropped. A startup sweep deletes any file in `offline-blobs/` that no outbox entry references.

## Outbox storage

> **DECISION NEEDED (D3): outbox storage.**
> - AsyncStorage, one key per user (`outbox:v1:<userId>`). Simple, but it shares the same
>   AsyncStorage as the cache.
> - **A JSON file via `expo-file-system`** (`Paths.document/outbox/<userId>.json`), written to a
>   temporary file and then renamed, so a crash never leaves a half-written file. Separate from the
>   cache.
> - `expo-sqlite`: transactional, but adds a native dependency for a queue that is usually under
>   100 entries.
>
> **Recommendation: JSON file via `expo-file-system`** (already a dependency). Photos are never
> stored inline. They live as separate files under `offline-blobs/`.

## Per-domain inventory

Legend: ✅ works today. 🔧 needs a backend change. ⛔ online only.

### Shopping list (`packages/shared/src/hooks/useShoppingList.ts`, `routes/shopping_list.py`)

| Action | Offline behaviour | Idempotency | Coalescing in queue |
| --- | --- | --- | --- |
| Add item(s), including Buy again chips and "add ingredients to list" | Optimistic row at the end of its category | ✅ client `id`. The server returns the existing row on replay. It returns 409 only if the same id comes with different text or category. | **add → delete** on the same id cancels both. **add → edit text** folds the text into the add, but only if the add is not yet in flight. Otherwise the edit stays a separate op. |
| Tick / untick | Optimistic move, using the same `toggleShoppingItem` | ✅ absolute `completed` | Keep only the **last** toggle per item. If the final value equals the value before the first queued toggle, drop them all (tick→untick→tick→untick = nothing sent; tick→untick→tick = one tick). A queued add plus a toggle stays as two ops: add first, then toggle. |
| Edit text | Optimistic | ✅ PATCH sets a value | Last value wins. |
| Delete item | Optimistic removal | ✅ in effect: a 404 on replay counts as success | Removes any pending toggle or edit for that id. Cancels a pending add (nothing is sent). |
| Reorder (drag) | Optimistic | 🔧 the server returns 422 unless the id set matches exactly. Another member adding or ticking anything makes the replay fail. | Last full order wins (one op). |
| Clear completed | Optimistic | 🔧 see D10 | Last one wins. Also removes pending toggles of items it clears. |
| Presence / item edit lock (`postPresence`) | ⛔ skipped silently while offline (best effort, as today) | — | Not queued |
| Duplicate text (adding "milk" twice) | — | — | See D16 |

> **DECISION NEEDED (D10): "Clear completed" queued offline.**
> - The server deletes whatever is completed **when the replay runs**. That can include items
>   another member ticked after you went offline.
> - 🔧 Send the explicit ids that were completed when the user tapped
>   (`DELETE /shopping-list/completed` with an optional body `{ ids: [...] }`). The server deletes
>   only those, and only if they are still completed. Old clients keep the current behaviour.
>
> **Recommendation: explicit ids.**

> **DECISION NEEDED (D11): reorder conflicts.**
> - 🔧 Make `PATCH /shopping-list/order` lenient. Apply the given order to the ids that still
>   exist and are active. Ignore unknown or completed ids. Append active items that are missing,
>   keeping their current relative order. Return 200.
> - Keep the strict server. On a 422, drop the reorder and show "Your reorder couldn't be synced".
>
> **Recommendation: lenient server.** The strict check gives no protection worth losing offline
> reorders for.

> **DECISION NEEDED (D16): the same item text added twice while offline.**
> - Keep both, as the app does online (two taps = two rows). This is the queue's normal
>   behaviour, because each add has its own id.
> - Merge: a second add whose normalized text matches an *active* item on the optimistic list
>   becomes a no-op and shows the "Already on your list" toast.
>
> **Recommendation: keep both (same as online).** Rapid double-taps on the *same* button are
> already guarded (CLAUDE.md rule). The outbox only de-duplicates replays of the same op id. If
> you want "Already on your list", it should be a separate feature that works online too.

Conflicts with other members: the shopping list gets full snapshots, so after a reconnect the
server list wins and our pending ops are re-applied on top. If an item was deleted by someone
else, a queued toggle or edit gets a 404 and is dropped silently (the item is gone for everyone).
If both people edited the text, the last one to reach the server wins. That is us when we replay,
which matches online last-writer-wins. A 409 "Item is being edited by another user" →
`retry` with backoff up to 5 attempts, then `failed`.

### Meal plan (`useMealPlanMutations.ts`, `routes/meal_plan.py`)

| Action | Offline | Idempotency | Coalescing |
| --- | --- | --- | --- |
| Add entries (recipe or free text) to a date | Optimistic entry | ✅ the server de-duplicates by dish per date. 🔧 Ids are generated by the server, so later ops can't reference an entry created offline. **Fix: accept an optional client `id` per item** (`MealPlanItemInput.id`). The server reuses it, and an existing id with the same household returns the existing entry. | add → delete cancels both. add → move rewrites the add's date. |
| Remove entry | Optimistic | ✅ the server returns 204 when the entry is missing | Cancels pending moves. Cancels a pending add. |
| Move entry to another date | Optimistic | A 404 counts as "gone" and is dropped silently. Moving onto a date that already has the same dish merges on the server, which is fine. | Several moves → the last target wins. If the final date equals the original, drop. |
| Plan a recipe created offline | Allowed | Its `dependsOn` is `recipe:<id>` | If the recipe create fails permanently, the dependent op fails and the user is told (see failure UI). |

Conflicts: two members add the same dish to the same day → the server de-duplicates. One member
deletes while the other moves → the move gets a 404 and is dropped. `meal_plan_changed` and the
resubscribe refetch, followed by the rebase, keep the view correct.

### Recipes (`useRecipes.ts`, `RecipeDetailScreen/*`, `NewRecipeScreen`, `routes/recipes.py`)

| Action | Offline | Idempotency | Coalescing / conflicts |
| --- | --- | --- | --- |
| View, browse, filter, cook mode, timers, servings scaling, unit toggle | Local ✅ | — | — |
| Favourite / unfavourite | Optimistic | 🔧 **the endpoint is a toggle, so a replay flips the result.** See D9. | Last state wins. A net no-op drops all. |
| Edit recipe (full `PUT`, `expected_edit_version`) | Optimistic. The full saved document is the op payload. | ✅ PUT sets a value. 🔧 Lock check: see D23. | Several edits → the **last payload** is kept, together with the **first** op's `expected_edit_version` (the version the user started from). 409 version conflict → D12. |
| Change a recipe photo | The picked image is copied to `offline-blobs/` and shown from its local URI | The upload op (`POST /images/thumbnail`) runs first. The edit op uses `dependsOn: upload:<opId>` and gets the returned URL filled in at replay time. | Several picks before sync: the last one wins and the older blobs are deleted. |
| Create a recipe from scratch (`NewRecipeScreen`) | Optimistic in the list | 🔧 **`POST /recipes` uses server ids, so a retry makes a duplicate recipe.** Fix: accept an optional client `id` in `RecipeSaveRequest`. An existing id with the same author returns that recipe (200). See D8. | create → edit folds the edit into the create. create → delete cancels both. |
| Delete recipe (author) | Optimistic removal | ✅ a 404 counts as success | Removes all pending ops for `recipe:<id>`. If the create is still pending, nothing is sent. |
| Remove from household, set households (`PUT /households`) | Optimistic | ✅ PUT and DELETE (404 = ok) | Last state wins. |
| Reorder my recipes (`PATCH /order`) | Optimistic | ✅ sets a value | Last wins. (Check that the server tolerates unknown ids, as with D11.) |
| Set related recipes (`PUT /related`) | Optimistic | ✅ | Last wins |
| Dismiss issue (`DELETE /issues/{code}`) | Optimistic | ✅ | One per (recipe, code) |
| Servings preference, dish-type tile (`PUT /preferences/...`) | Optimistic | ✅ | Last wins per key |
| Ingredient swap (AI substitutes) | ⛔ needs AI. The swap *result* is saved through the edit op, so only the AI call is online-only. | | |
| Unit preview on edit (`POST /unit-preview`) | ⛔. Offline: the preview is hidden and the edit still saves. | | |
| Public share link | ⛔ | | |
| Add public recipe to library (deep link) | ⛔ (the recipe itself has to be fetched) | | |
| Linked-recipe import (`POST /linked-recipes`) | ⛔ in v1. It could be treated like imports later. | | |
| CSV import | ⛔ | | |
| Semantic search | Local fallback (D22) | | |

> **DECISION NEEDED (D9): favourite idempotency.**
> - 🔧 Add `PUT /recipes/{id}/favourite` with body `{ is_favourite: bool }` and keep the old toggle
>   `POST` for web and old app builds.
> - Client-only workaround: before replaying, fetch the current state and toggle only if it
>   differs. That is racy and costs an extra round trip.
>
> **Recommendation: the new PUT endpoint** (one file per endpoint if the branch uses that layout).

> **DECISION NEEDED (D8): how to make create endpoints idempotent.**
> - **Per-endpoint client ids**: recipe create and meal-plan entries get an optional `id`, the same
>   way the shopping list already works. Later queued ops can then reference the entity before it
>   exists on the server.
> - A generic `Idempotency-Key` middleware: a table of (user, key) → stored response with 24 h
>   expiry. It covers every POST, but does **not** give us ids to reference offline.
>
> **Recommendation: per-endpoint client ids.** Always send `Idempotency-Key: <op id>` too, so the
> middleware can be added later without changing the client.

> **DECISION NEEDED (D12): an offline recipe edit hits a version conflict (409) when it replays.**
> Example: you edited "Lasagne" offline while your partner edited it online.
> - a. Last writer wins: resend without `expected_edit_version`. The partner's changes are
>   silently lost.
> - b. **Ask the user.** The op is set to `conflict` and the recipe gets a banner: "Your offline
>   changes conflict with changes by {name}. Keep mine / Keep theirs". "Keep mine" resends with the
>   server's current version. "Keep theirs" drops the op. No field-level merge.
> - c. Discard the local edit and show a toast.
>
> **Recommendation: b.**

> **DECISION NEEDED (D13): editing a recipe offline when the edit lock can't be taken.**
> - **Allow it.** `useEditDraft` already keeps editing on network trouble. Mark the draft "will
>   sync when online". D12 handles the conflict.
> - Block offline editing with "Editing needs a connection".
>
> **Recommendation: allow.**

> **DECISION NEEDED (D14): creating a new recipe offline, including a photo.**
> - **Allow the full flow.** The photo is kept as a local blob and uploaded before the create (an
>   op dependency). The new recipe shows a "Waiting to sync" badge until it is created.
> - Allow it, but without a photo while offline.
> - Online only.
>
> **Recommendation: allow the full flow.** The upload op already exists for edits, so it's the
> same machinery.

> **DECISION NEEDED (D23): a stable client id per installation.**
> `X-Carrot-Client-Id` changes on every app launch. After a restart, the app's own edit lock (or
> a lock left from before going offline) looks like "you on another device" and the PUT can be
> rejected with 409.
> - **Persist the client id per installation** (SecureStore/AsyncStorage) and reuse it across
>   launches.
> - Keep it per launch, and have the replay engine treat a `same_user` lock 409 as retryable once
>   the lock's TTL expires.
>
> **Recommendation: persist per installation.** Check that SSE self-echo suppression still
> behaves when two launches overlap; that is a non-issue on mobile.

### Imports (URL, text, photo, share extension, quick actions; `enqueueImport.ts`, `useAddRecipeActions.ts`, `useDrainPendingShareImports.ts`, `routes/imports.py`)

Behaviour:

- An offline import is accepted immediately, with the success haptic. A placeholder job appears
  in the Home import list with a new client-only status, **`queued_offline`**, and the label
  "Waiting for connection". The `common.deviceOffline` alert in `useAddRecipeActions` goes away.
- When the app is back online, the op POSTs `/imports/jobs` with its existing `idempotency_key`
  (✅ the server already replays by key). The placeholder is then swapped for the real job, as it
  is today.
- **Photos:** stop using `base64: true` in the picker for queued imports. Copy the picked file to
  `offline-blobs/<opId>.jpg` and read the base64 only when replaying. Never keep base64 in the
  outbox JSON. The picker quality (0.7) stays.
- **Share extension:** the Swift side doesn't change. It still POSTs directly when it can and
  falls back to `PendingShareQueue`. `useDrainPendingShareImports` stops calling the API itself.
  For each pending item it creates an outbox import op that reuses the item's `idempotencyKey`,
  moves the image from the app group container into `offline-blobs/`, and then removes the item
  from the app group. After that the outbox handles connectivity, so nothing is lost when the
  drain runs offline.
- Cancel on a `queued_offline` job removes the op and deletes its blob (nothing is sent). Cancel,
  dismiss, retry and "import anyway" on **server** jobs are queued too. They are idempotent by job
  id and coalesce to one op per (job, action). Cancel after retry → cancel wins.
- `WebViewImportScreen` / device HTML capture (`captured-html`) is ⛔ online only (it has to load
  the page).
- Quota: a 429 or quota error on replay → the op becomes `failed`. The placeholder shows the
  normal quota failure message.

De-duplication in the local queue (the user asked for this specifically):

| Input | Key | When it matches a pending import op |
| --- | --- | --- |
| URL | `import:url:<normalizeSourceUrl(url)>`. This is a TS port of the server's `normalize_source_url`: lowercase scheme and host, strip `www.`, drop the fragment and trailing slash, drop `utm_*`, `fbclid`, `igshid`, `gclid` and `ref`, sort the remaining params. Shared fixtures keep both versions in sync. | Not enqueued again. Toast: "Already waiting to import". The placeholder pulses or scrolls into view. |
| Text | `import:text:<sha256(trim + collapse whitespace + lowercase)>` | Same |
| Photo | `import:image:<sha256(file bytes)>` (expo-crypto) | Same. See D15. |

> **DECISION NEEDED (D15): how far offline duplicate detection goes.**
> - a. Pending queue only (URL + text + photo hash).
> - b. a, plus **a check against the cached library**. If the normalized URL matches an existing
>   recipe's `source_url` in the cached `['recipes']`, show the same choice the server gives
>   online ("You already have this recipe — Open / Import anyway") before queueing. The server
>   still runs its own duplicate check on replay.
> - c. a, without photo hashing (to avoid reading large files).
>
> **Recommendation: b**, including photo hashing. The hash runs once, on a file already on disk.

### Households, invitations, account, settings

| Action | Offline |
| --- | --- |
| Switch active household (`PATCH /me/active-household`) | ⛔ (D7) |
| Create, join by code, leave household, rotate code, invite, remove member, promote, accept or decline an invitation | ⛔. Server-authoritative, involves other people or codes. |
| Rename household, household allergens (`PATCH /households/{id}`) | D17 |
| Preferences (`PUT /preferences`, partial): week start, units, language, shopping categories, show completed, auto-substitute, personal allergens, analytics consent | Optimistic ✅. Partial payloads are merged in the queue (later fields win), so there is one op. Language changes the UI at once. Note: a change to personal allergens triggers the allergen recheck on the server after sync. |
| Nickname (`PATCH /users/me`, `updateMyNickname`) | Optimistic and queued. Last wins. |
| Delete account | ⛔ |
| Push device register/unregister, live activity | Not user actions. Best effort, retried by their existing hooks when the app is foreground and online. Not in the outbox. |
| Bug report | Uses Sentry feedback. The Sentry RN SDK caches envelopes offline. Verify, otherwise ⛔. |
| Login, signup, email codes, Google, Apple | ⛔. The auth screens show the pill and an inline "You're offline" hint instead of the generic error. |
| Logout | Works offline locally (the server logout is best effort, as today). See D18. |

> **DECISION NEEDED (D6): household scope of queued writes.**
> - 🔧 Every outbox request sends `X-Carrot-Household-Id: <entry.householdId>`.
>   `get_active_household_id` uses it when the user is a member, and otherwise returns 403 → op
>   `failed` ("You're no longer in {household}"). It does **not** change the user's stored active
>   household.
> - Drain the queue before allowing a household switch, and block the switch while ops are
>   pending.
>
> **Recommendation: the header** (and D7 below). It is robust even if a switch happens on
> another device while this one is offline.

> **DECISION NEEDED (D7): switching household while offline.**
> - **Online only.** Query keys are not scoped by household, so the cache only holds the current
>   household's data.
> - Scope every query key by household id and persist all households' data. It works offline,
>   but it's a big refactor and needs more cache space.
>
> **Recommendation: online only for v1.**

> **DECISION NEEDED (D17): household rename and allergens offline.**
> - **Queue them** (PATCH sets a value, last wins). They are admin-only and rare, and conflicts
>   are last-writer-wins, the same as online.
> - Online only.
>
> **Recommendation: queue them.**

## Error handling during replay

| Response | Class | Action |
| --- | --- | --- |
| Network error, timeout, 5xx, 502/503 during a deploy, 429 (except quota) | `retry` | Backoff. The op stays first in its entity chain. |
| 401 | `auth` | **Pause the whole engine.** Do not drop anything. See D19. |
| 404 on delete, cancel or dismiss; 404 on toggle/edit/move of an entity someone else deleted | `drop-ok` | Remove silently. Rebase. |
| 403 (no longer a member, not the author), 422 validation, 409 shopping id mismatch, quota exhausted | `drop-failed` | Remove, rebase (which is the rollback), and record it for the failure UI (D20). |
| 409 recipe version conflict | `conflict` | D12 |
| 409 item locked by another user | `retry` ×5, then `drop-failed` | |

> **DECISION NEEDED (D19): a 401 during replay (token expired after 30 days offline, or revoked).**
> - **Keep the outbox and cache for that user id.** Show the login screen. After a login **as the
>   same user**, resume replay. A different user gets a fresh outbox, and the old one is deleted
>   once that login succeeds. `SessionQueryProvider` stops clearing the cache before it
>   knows who logs in next.
> - Today's behaviour: wipe everything on 401.
>
> **Recommendation: keep for the same user.** Separately (not in this spec), a sliding token
> refresh would make this rare.

> **DECISION NEEDED (D18): logout with unsynced changes.**
> - **Warn**: "N changes haven't synced yet. Log out anyway?" with Cancel / Log out (discard).
>   When online, try a quick drain first, with a spinner of at most 5 s.
> - Discard silently.
> - Keep them for the next login of the same user.
>
> **Recommendation: warn.**

## UI

> **DECISION NEEDED (D21): showing pending changes.**
> - The pill shows the count: "Working offline · 3 changes waiting". When online with ops still
>   draining, show nothing, or a tiny "Syncing…" if draining takes longer than 3 s.
> - Per-item badges everywhere (shopping rows, meal plan entries, recipes).
> - Nothing beyond the pill.
>
> **Recommendation:** the count in the pill. Per-item badges only for imports ("Waiting for
> connection") and for recipes created offline ("Waiting to sync"). Shopping and meal-plan rows
> look normal, because the whole point is that they behave as if online.

> **DECISION NEEDED (D20): showing ops that failed for good.**
> - A toast per failure ("Couldn't sync: tick 'Milk'"), plus an **"Unsynced changes" row in
>   Settings**, visible only when there are failed or conflict entries. It lists them with
>   Retry / Discard.
> - Toasts only.
>
> **Recommendation:** a grouped toast ("2 changes couldn't be synced", tapping opens the list)
> plus the Settings list.

> **DECISION NEEDED (D22): online-only actions and search.**
> - Online-only actions stay visible and tappable. A tap shows the toast "Needs an internet
>   connection" through one `requireOnline(action)` helper. Or: disable/grey them out.
> - Semantic search offline: show the local title and ingredient matches on cached recipes, with
>   a "Smart search needs a connection" hint.
>
> **Recommendation:** the tap-then-toast helper (easy to find, and it never shows the generic
> network error), plus the local search fallback.

Rapid repeated taps: enqueueing is synchronous and the reducer coalesces, so 10 taps on a tick
leave at most one op. Import entry points keep their existing `inFlight` guard, plus the queue
de-duplication above. Online-only buttons keep their current loading/guard states.

**D25 (decided): no background sync.** The queue drains when the app opens or returns to the
foreground, and on reconnect. When the app goes to the background, it uses the short OS grace
period (iOS `beginBackgroundTask`-style, about 30 s; the Android equivalent) to finish sending what
is already queued. Background sync is explicitly **out of scope**: no `expo-background-task`, no
background `URLSession`. Queued changes that don't finish in the grace period wait for the next
app open.

### Status pill

The existing "Working offline" pill becomes a connection/sync status pill (see
`mobile-offline-indicator.md`). It is one pill that morphs between states, and it never shows if
the device was offline for less than 1 s:

1. **Offline**: red, `wifi.slash`, "Working offline" (after 1 s offline).
2. **Back online, syncing**: neutral surface with a small spinner, "Back online · Syncing N
   changes" (plural per locale), or "Back online · Syncing…" when the count is unknown.
3. **All synced**: green check, "All synced", held about 1.5 s, then it slides away.

If the connection drops again mid-sync, it goes back to state 1.

`useSyncStatus()` (`apps/mobile/src/hooks/useSyncStatus.ts`) returns `{ pendingCount, isSyncing }`.
Today it only watches React Query fetches/mutations, and the count is unknown. Once the queue
exists, `pendingCount` is the number of queued ops not yet acknowledged, and `isSyncing` is the
queue drain state (including the background grace-period flush), so the pill shows the real count.
It also feeds D21 (the pending count in the pill).

## Backend changes

Every change is backward compatible (old app builds and web keep working). Follow the route
layout of whatever branch implements it. `testing` uses single-module routes; `web-redesign` uses
one endpoint per file.

1. **`X-Carrot-Household-Id` override** in `get_active_household_id` (`routes/context.py`). It
   checks membership and does not persist the value (D6).
2. **Favourite set endpoint** `PUT /recipes/{id}/favourite` `{ is_favourite }`. Idempotent. Keep
   the `POST` toggle (D9).
3. **Recipe create accepts a client `id`.** An existing id with the same author → 200 with the
   existing recipe. A different author → 409 (D8).
4. **Meal-plan add accepts a client `id` per item**, with idempotent handling of existing ids (D8).
5. **Clear completed with explicit `ids`** (optional body) (D10).
6. **Lenient shopping reorder** (D11). Also check `PATCH /recipes/order` with unknown ids.
7. *(Optional, later)* a generic `Idempotency-Key` middleware. The client sends the header from
   day one.
8. Tests (pytest) for each: a duplicate request does nothing extra, and a foreign household or
   author is rejected.

Shared client (`packages/shared/src/api/client.ts`):

- Allow per-call extra headers (`X-Carrot-Household-Id`, `Idempotency-Key`).
- Network failures throw a typed `NetworkError` (it can subclass `Error`, with the same message
  for UI compatibility) so `classify` doesn't need to match on text.
- `getMe` must not hide network errors (see the cold-start fix).
- The live-event hub can be paused and resumed from outside (connectivity).

## Web and shared code

The domain actions (for example `useShoppingList().toggle`) keep their public signatures. They now
call `outbox.enqueue(op)`. On **web**, `OutboxProvider` gives an in-memory "direct" engine with no
persistence. It drains at once and behaves like today's mutations, so web loses nothing and gains
the same coalescing. Pure modules (`coalesce`, `apply`, `classify`, `importDedupe`) have no React
Native imports.

## Translations (all 7 locales)

New keys (final wording at implementation time):

- `offline.pendingCount` ("{{count}} changes waiting", plural forms)
- `offline.unreachable` ("Can't reach Carrot")
- `offline.needsConnection` ("Needs an internet connection")
- `offline.syncFailedToast` ("{{count}} changes couldn't be synced")
- `offline.unsyncedTitle`, `offline.retry`, `offline.discard`
- `offline.logoutWarning.title` / `.message` / `.confirm`
- `offline.recipeConflict.message` / `.keepMine` / `.keepTheirs`
- `imports.waitingForConnection`, `imports.alreadyQueued`
- `recipe.waitingToSync`
- `search.smartNeedsConnection`
- `household.noLongerMember` ("You're no longer in {{name}}")

## Phases

Each phase ships on its own and leaves the app consistent.

0. **Foundation**: wire `onlineManager` and `focusManager`, the cold-start auth fix
   (`auth:lastUser`), 30-day cache retention and the dehydrate filter, pausing SSE while offline,
   the `requireOnline` helper and toast, `NetworkError`, a stable client id (D23). This alone
   removes the generic error and the offline-logout bug.
1. **Outbox core**: `packages/shared/src/offline/*` with vitest coverage, mobile file storage,
   the replay engine, `OutboxProvider`, the pill count. Migrate the **shopping list** (backend 1,
   5, 6).
2. **Meal plan, preferences, nickname, favourites** (backend 2, 4).
3. **Imports**: `queued_offline`, photo blobs, the de-duplication table, share-extension drain into
   the outbox, the duplicate prompt against the cached library.
4. **Recipes**: create (backend 3), edit, delete, households, related, thumbnails as dependent
   upload ops, the conflict banner (D12).
5. **Polish**: the Unsynced changes screen (D20), household admin ops (D17), logout warning,
   thumbnail prefetch (D5), meal-plan month prefetch.

## Testing strategy

- **Unit (vitest, `packages/shared`)**:
  - The `coalesce` table: every rule above, plus a property test. For random op sequences, check
    that `apply(server, coalesce(ops)) == apply(server, ops)` for each domain, and that the
    coalesced queue is never longer than the original.
  - `applyPending` is idempotent: applying it twice gives the same result as once.
  - `classify` against each status code.
  - `normalizeSourceUrl`, run against **shared fixture cases also run by the Python test**.
  - The replay engine with a fake transport and fake clock: ordering, single-flight, backoff
    reset on going online, a 401 pause, a failed entry blocking only its entity chain,
    `dependsOn` failing in a cascade, and a crash halfway (reload from storage while an op is
    `inflight` → it is sent again, and that is safe because it is idempotent).
- **Backend (pytest)**: every backend change, including duplicate requests and foreign scope.
- **Mobile integration**: render hooks with a mocked `expo-network` and the in-memory storage
  adapter. Toggling online and offline drains the queue, and an SSE snapshot during pending ops
  keeps the optimistic state.
- **Manual device matrix (dev build)**, with Airplane mode and Network Link Conditioner "100%
  loss" / "Very bad network":
  - Cold start offline → cached home, not the login screen.
  - Tick, untick and tick fast while offline, then come back online → one request, and the final
    state is correct on a second device.
  - Add and delete offline → nothing is sent.
  - Kill the app with a queue → relaunch offline → the queue is still there → online → it drains.
  - A photo import offline → kill → relaunch → online → the import runs.
  - Share the same URL twice from Safari while offline → one import.
  - Two devices in one household: device A offline ticks and edits, device B deletes the same
    item. Reconnect A → no error, B's delete wins.
  - Offline recipe edit against an online edit on another device → the conflict banner.
  - Token expiry: set the dev server's `BEARER_TOKEN_LIFETIME` to 2 min → queue offline → wait →
    online → login screen → log in again → the queue drains.
  - Household switch on another device while this one is offline → the queued ops land in the
    original household.
- **Observability**: Sentry breadcrumbs for enqueue, coalesce, replay and drop. A measurement for
  queue length and the age of the oldest op at drain time. The existing `EXPECTED_NETWORK_ERROR`
  filter stays.

## Open decisions

Each one has a recommended answer. Reply with the numbers you disagree with.

1. **D1 Mechanism**: custom outbox + React Query as the read cache (vs RQ paused mutations or a
   sync engine). *Rec: custom outbox.*
2. **D2 Single path**: every queueable write goes through the outbox, online too. *Rec: yes.*
3. **D3 Outbox storage**: a JSON file via expo-file-system with atomic writes, photos as separate
   files. *Rec: yes.*
4. **D4 Cache**: 30-day retention, keep AsyncStorage but measure the size, prefetch meal plan
   current month ±1. *Rec: yes.*
5. **D5 Images**: prefetch recipe thumbnails to disk on Wi-Fi. *Rec: yes.*
6. **D6 Household scope**: an `X-Carrot-Household-Id` header on queued requests (backend
   change). *Rec: yes.*
7. **D7 Household switch offline**: online only. *Rec: online only.*
8. **D8 Create idempotency**: client ids for recipe create and meal-plan entries, plus an
   `Idempotency-Key` header sent from day one. *Rec: yes.*
9. **D9 Favourite**: new idempotent `PUT /favourite`, old toggle kept. *Rec: yes.*
10. **D10 Clear completed offline**: clear only the ids that were completed at tap time
    (backend change). *Rec: yes.*
11. **D11 Shopping reorder**: make the server lenient about changed id sets. *Rec: yes.*
12. **D12 Recipe edit conflict on replay**: a "Keep mine / Keep theirs" banner. *Rec: yes.*
13. **D13 Offline recipe editing without the edit lock**: allow. *Rec: allow.*
14. **D14 New recipe offline incl. photo**: allow, with a deferred upload op. *Rec: allow.*
15. **D15 Import duplicate detection**: pending queue (URL, text, photo hash) plus a check
    against cached library `source_url`s with the same "Open / Import anyway" choice. *Rec: yes.*
16. **D16 Same shopping text added twice offline**: keep both, same as online. *Rec: keep both.*
17. **D17 Household rename/allergens offline**: queue them; membership actions stay online only.
    *Rec: queue.*
18. **D18 Logout with unsynced changes**: warn and offer to discard (try a 5 s drain first if
    online). *Rec: warn.*
19. **D19 401 during replay**: keep the outbox and cache for the same user across re-login, and
    stop wiping the cache on 401. *Rec: yes.*
20. **D20 Permanent failures**: a grouped toast plus a Settings "Unsynced changes" list with
    Retry / Discard. *Rec: yes.*
21. **D21 Pending UI**: a count in the pill, per-item badges only on imports and offline-created
    recipes. *Rec: yes.*
22. **D22 Online-only actions and search**: tap → "Needs an internet connection" toast, and
    local search fallback with a hint. *Rec: yes.*
23. **D23 Stable client id**: persist `X-Carrot-Client-Id` per installation. *Rec: yes.*
24. **D24 Server unreachable while online**: a "Can't reach Carrot" pill variant after 3
    consecutive network failures. *Rec: yes.*
25. **D25 Background sync**: DECIDED. No background sync; flush on open/foreground and use the short
    background grace period to finish the queue. Out of scope: background tasks.

