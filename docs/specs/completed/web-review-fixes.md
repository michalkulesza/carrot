# Web app review: fixes backlog

Source: full review of `apps/web` (plus the `packages/shared` hooks it uses) on 2026-12-15.
Five areas were reviewed: data/auth/security, recipes, meal plan + shopping, settings/auth/shell, build/delivery.
Items marked **(verified)** were checked against the code by hand; the rest come from the reviewers' code reading and should be confirmed while fixing.

Paths: `W` = `apps/web/src`, `S` = `packages/shared/src`.

---

## 1. Fix first (real risk, small fixes)

- [x] **Unsafe URL schemes stored and opened (verified).** `source_url` and `ingredient_links` are plain `str` with no scheme check (`services/api/src/api/models.py:416, 559, 593`; `ImportRequest.url` at ~498). Sinks: `W/components/RecipeDetailModal/UnresolvedLinkMenu.tsx:48` (`window.open(url)`, **not** protected by React), plus `href` in `LinkedRecipeLink.tsx:52`, `RecipeHeroSection.tsx:232`, `RecipeViewLayout.tsx:234`, `RecipeIssueBanner.tsx:77` (React 19 blocks `javascript:` in `href`, but don't rely on it). Reaches signed-out visitors via public share pages.
  - Fix: pydantic validator allowing only `http`/`https` (+ length cap) on all URL fields; shared `safeHttpUrl(u): string | null` in `S` (reuse parsing in `S/utils/importSource.ts:16`) applied at every sink, falling back to plain text.
- [x] **Public source maps (verified).** `apps/web/vite.config.ts:23` `sourcemap: true`; `.map` (~9.9 MB) ships in the nginx image.
  - Fix: `sourcemap: 'hidden'` + `sentryVitePlugin({ sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] } })`. Sentry symbolication is unaffected (matches by debug ID). After the first deploy, open one Sentry error and confirm it shows original source; if the CI token is wrong there is no public-map fallback any more.
- [x] **No security headers (verified: none in `apps/web/nginx.conf`, no `header` lines in prod Caddyfile).**
  - Fix in nginx (`add_header ... always`; repeat in locations that declare their own headers, or use an include): `X-Content-Type-Options nosniff`, `Referrer-Policy strict-origin-when-cross-origin`, `Permissions-Policy "camera=(), microphone=(), geolocation=()"`, `X-Frame-Options DENY`, `server_tokens off`.
  - CSP with `frame-ancestors 'none'`, `script-src 'self' https://accounts.google.com`, `connect-src` for Sentry + Mixpanel EU + R2, `img-src` for R2. Roll out as `Content-Security-Policy-Report-Only` first (HeroUI / framer-motion / Sentry feedback inject inline styles).
  - HSTS in Caddy: `header Strict-Transport-Security "max-age=31536000; includeSubDomains"`.
- [x] **Placeholder AdSense script on every page (verified).** `apps/web/index.html:16` loads `adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX` before consent; `W/components/AdUnit.tsx` is never imported.
  - Fix: delete the script tag and `AdUnit.tsx`.
- [x] **App stuck on spinner if startup `getMe` fails (verified).** `W/context/AuthContext.tsx:109` — `getMe().then(...)` has no catch; network error leaves `loading` true forever.
  - Fix: try/catch/finally so `setLoading(false)` always runs; on network error show a retry state, not a login redirect.
- [x] **Previous household's data shown after switching (verified).** `W/components/AppShell/index.tsx:57-65` uses `invalidateQueries`, so old recipes / meal plan / shopping list stay visible and editable while refetching.
  - Fix: `resetQueries`/`removeQueries` for those keys on switch, or include `activeHouseholdId` in the query keys. (Drop the redundant `['recipes','stats']` invalidation.)
- [x] **Logout leaves user data in localStorage (verified).** `W/context/AuthContext.tsx:228` — `pk-timers`, `wakelock-timers`, `cook-mode-ingredient-rail`, `carrot.recipes.view`, `shopping.collapsedAisles` survive logout; next user on a shared browser sees previous user's timers (recipe titles, step text) and notifications may fire.
  - Fix: clear user-data keys in `logout` and `handleUnauthorized`, or key them by `user.id`.
- [x] **Pending-signup token in localStorage.** `W/context/AuthContext.tsx:48-50, 162, 191` stores `{email, token}` indefinitely; the token is a bearer for `completeSignup`.
  - Fix: `sessionStorage` with an expiry, or keep the token in memory only and re-verify after reload.
- [x] **Allergen change lost if you leave within 500 ms (verified).** `W/pages/SettingsPage/useAllergenAutosave.ts:41-65` cleanup clears the timeout without saving. Also: `editRevision !== 0` stops re-syncing from server; rapid saves can land out of order.
  - Fix: flush pending save in cleanup when dirty; serialize saves (mutation + `onSettled` invalidation).

---

## 2. Performance

### Bundle & delivery
- [x] **No code splitting.** `W/App.tsx:1-20`, `W/components/AppShell/RoutedAppShell/index.tsx:24-28`; single `index-*.js` 2.56 MB + 508 KB CSS. Fix: `React.lazy` + `Suspense` for Recipes, MealPlan, ShoppingList, Settings, auth pages, `RecipeDetailModal`/`CookMode`, `AddRecipeModal`, print helpers, dnd-kit shopping code. Add `manualChunks` for vendor groups (react, sentry, heroui, motion).
- [x] **All 7 locales bundled eagerly.** `S/i18n.ts:1-18`. Fix: keep `en` static, load others with dynamic `import()` + `addResourceBundle`.
- [x] **Google Identity script loads on every page.** `apps/web/index.html:17`. Fix: load it on demand in `GoogleSignInButton`.
- [x] **Sentry `tracesSampleRate: 1.0`.** `W/lib/sentry.ts:16`. Fix: 0.05–0.2 or a `tracesSampler`; consider `lazyLoadIntegration('feedbackIntegration')`.
- [x] **nginx compression/caching.** `apps/web/nginx.conf:6-21`: add `gzip_vary on; gzip_min_length 1024; gzip_comp_level 6;` (or pre-compressed brotli/gzip_static; check whether Caddy `encode` is preferable). `Cache-Control: no-cache` for `index.html` and SPA fallback; moderate `max-age` for non-hashed public files.
- [x] **Preconnect** to the R2 image origin in `index.html` (via `transformIndexHtml` + `VITE_R2_PUBLIC_URL`). Low gain.
- [x] `public/get-app/phone-photo.jpg` → WebP/AVIF. Minor.

### React Query
- [x] **No QueryClient defaults (verified).** `W/App.tsx:22` bare `new QueryClient()` → `staleTime: 0`, refetch on every focus/mount; the recipe library refetches on tab focus although SSE keeps it fresh. Fix: `defaultOptions.queries: { staleTime: 30_000–60_000, retry: 1 }`, `refetchOnWindowFocus: false` for SSE-backed queries.
- [x] **Over-broad invalidations.** `invalidateQueries({ queryKey: ['recipes'] })` prefix-matches detail / semantic-search / stats / mine (`S/hooks/useRecipes.ts` toggleFavourite `onSettled`, `W/components/AppShell/index.tsx:89-93`). `['shopping-list']` also refetches buy-again (`S/hooks/useShoppingList.ts:43, 251, 265, 279`). Fix: `exact: true` or narrower keys.
- [x] **Out-of-order import refetch.** `S/hooks/useImportJobs.ts:49-53` calls `api.listRecipes()` per succeeded event and `setQueryData`; older response can overwrite newer. Fix: `invalidateQueries({ queryKey: ['recipes'], exact: true })`.
- [x] **Aggressive polling.** Invitations every 10 s (gate) / 30 s (bell) (`W/context/HouseholdContext.tsx:34-35`); allergen recheck 1 s, and 15 s forever if the query errors (`W/components/AppShell/RoutedAppShell/index.tsx:84-99`). Fix: back off with a cap, stop on error; consider SSE for invitations.
- [x] `setQueryData(['recipes'], (old = []) => ...)` writes `[]` before the list loads and flashes the empty state (`W/components/AppShell/index.tsx:66`). Fix: return `old` when undefined.

### Rendering
- [x] **Recipes page renders mobile + desktop at once.** `W/pages/RecipesPage/index.tsx:312-324` vs `338-353`; mobile list hidden by `md:hidden` but mounted (thumbnails still download); two `RecipeSearch` inputs (`:224`, `:251`); `NextMealCard`/`FilterBar` mounted on desktop. Fix: branch on existing `isDesktop` (`:67`).
- [x] **No memoization of list rows.** `RecipeRow`, `RecipeGridCard`, `RecipeCard`, shopping `WebItemRow`/`WebAisleCard`/`SortableItemRow`, meal plan `DayRow`/`DishChip`, picker `RecipeRow` — none use `memo`, and their props are unstable:
  - `W/components/RecipesTable/index.tsx:284-302`: fresh `menuItems`, `selection`, inline closures per row → build menu lazily in `RowMenu`, pass stable `(recipe)` handlers.
  - `W/pages/RecipesPage/helpers.ts:276-285` `applyFavouriteOverrides` clones every recipe → return `r` unchanged when no override.
  - `W/pages/RecipesPage/RecipeActions/useRecipeActions.ts:138` `buildMenuItems` unstable → refs / `useEvent`.
  - `S/hooks/useShoppingList.ts:282-284`: `incompleteItems`/`completedItems` re-filtered each render, `items = data ?? []` new array → `useMemo` + module-level `EMPTY`.
  - `W/pages/ShoppingListPage/useDesktopActions.ts:29-102`, `useShoppingUndo.ts:16-36` depend on whole `useMutation` results → depend on `mutate`/`mutateAsync`.
  - `W/pages/MealPlanPage/index.tsx:74-81` `entriesByDate` rebuilds all 14 day arrays.
- [x] **Timer context re-renders every second.** `W/context/TimerContext.tsx:239-260, 340-362` returns a new Map each tick; every `StepTimerChip`, `CookMode`, `TimersCard` re-renders; localStorage write every tick (`:234-236`). Fix: split actions/state contexts, update state only on status changes, per-chip `useNow` tick, persist only on structural changes. Also parse storage once (`:209-214` calls `loadFromStorage` twice).
- [x] **Search writes URL every keystroke.** `W/pages/RecipesPage/useRecipeBrowseState.ts:494, 522`; re-parses, refilters, re-sorts full list; Safari throws after ~100 `replaceState` in 30 s. Fix: local input state, debounce URL ~200 ms, `useDeferredValue` for the list.
- [x] **Meal-plan picker renders every recipe per keystroke.** `W/pages/MealPlanPage/SidePanel/Picker/index.tsx:113`, `usePickerBrowse.ts:70-79`. Fix: `useDeferredValue`, memo rows, stable `onAdd`, cap/virtualize.
- [x] **Search panel results uncapped.** `W/pages/RecipesPage/RecipeSearch/SearchPanel.tsx:84, 92`. Cap ~20 + "show all".
- [x] **Images.** `W/components/NetworkImage.tsx:87-95` no `loading="lazy"`, `decoding="async"`, width/height. Add defaults + `eager` prop for above-the-fold/hero.
- [x] **Sidebar mounted on phones.** `W/components/Sidebar/index.tsx:99-165` hidden by CSS only, runs queries; `RoutedAppShell` re-renders it on every route change; `imports={{...}}` inline object. Fix: mount only on `md`, `memo`, memoize props.
- [x] **PageTransition extra render on search/hash changes.** `W/components/PageTransition/index.tsx:20-27, 53-62`. Derive `displayLocation` during render when pathname unchanged.
- [x] **Week navigation shows spinner and resets scroll.** `W/pages/MealPlanPage/WeekList.tsx:35`, `useWeekEntries.ts:15-17`. Use `placeholderData: keepPreviousData`, prefetch neighbouring month.
- [x] **Login animation runs forever at 60 fps.** `W/components/Auth/FeatureOrbit/useFeatureOrbit.ts:126-165, 196-203` reads `offsetWidth/Height` of 7 cards per frame, writes `filter: brightness()`. `useCycle.ts:15-24` intervals run for hidden cards. Fix: cache sizes in ResizeObserver, use opacity, pause on `visibilitychange`/off-screen/idle, run cycles only for the active card. Share one `useMediaQuery` (duplicate in `FeatureOrbit/useMediaQuery.ts` recreates `subscribe` each render).
- [x] **Auth layout remounts per auth route** (`W/components/Auth/AuthLayout/index.tsx:16-24`) — orbit restarts. Use a shared layout route with `<Outlet/>`.
- [x] Small: `availableGroups(recipes)` computed twice (`W/pages/RecipesPage/index.tsx:97-98`); `PreviewBody.tsx:37` mounts a second `useRecipes()`; `S/taxonomy/sort.ts:53` `localeCompare` per comparison → hoisted `Intl.Collator`; `ContextMenu` scroll listener not passive (`W/components/ContextMenu/index.tsx:93-96`).

---

## 3. Data sync and correctness

### Shopping list (`S/hooks/useShoppingList.ts`, `W/pages/ShoppingListPage`)
- [x] **Failed mutations roll back silently.** No `onError` toast for add/toggle/reorder/rename/remove/clear. Fix: shared `onError` → `toast.danger(t('shoppingList.changeNotSaved'))` (key exists).
- [x] **Live snapshots overwrite optimistic rename/remove/clear (verified: `editText`/`remove` bypass the write queue).** `S:236-281`, guard at `S:42`. Deleted items reappear, renames flicker back. Fix: route through `enqueueWrite` + pending counter.
- [x] **Add-then-delete race.** Remove can reach server before the queued add → item you deleted stays. Same fix.
- [x] **Bulk actions = N requests + N refetches.** `useDesktopActions.ts:36-42, 71-76, 104-113`; items flicker back; one failure restores a stale whole-list snapshot. Fix: bulk endpoints or one optimistic update + one request; per-item rollback.
- [x] **Whole-list rollback on rename/remove failure** wipes unrelated optimistic changes (`S:248-250, 262-264, 276-278`). Roll back per item.
- [x] **Undo after a failed delete duplicates the item.** `useShoppingUndo.ts:16-36`, `useDesktopActions.ts:55-58`. Show undo only on success.
- [x] **Reorder sends whole board, last write wins.** `useShoppingDrag.ts:174-190`. Send only changed aisles.
- [x] **Presence lock stuck if editing row unmounts.** `WebItemRow/index.tsx:43-49`, `SortableItemRow/index.tsx:82-87`, keepalive in `S:75-92`. Fix: call `onEditEnd` on unmount; server-side expiry. Skip `stop` when not editing (`S:90, 99`).
- [x] **`pendingWriteCountRef` can get stuck > 0** (`S:44-45, 118, 160, 205`) → live snapshots ignored for the session. Decrement in `onSettled`.
- [x] **Escape may still save the edit** via blur on unmount (`WebItemRow:60-64`, `SortableItemRow:95-99`). `cancelledRef`. (Unconfirmed at runtime.)
- [x] **No `maxLength`** on AddBar / AddToAisleRow / AddItemRow / edit inputs. Match server limit (~200).

### Meal plan
- [x] **Optimistic ids collide.** `S/hooks/useMealPlanMutations.ts:61, 65` `optimistic-${date}-${index}` → duplicate keys, wrong placeholder replaced. Use `crypto.randomUUID()`. Disable `DishChip` menu/drag for optimistic entries.
- [x] **Live events clobber in-flight optimistic updates.** `S/hooks/useMealPlanStream.ts:35`, `M:90-95`. Skip/defer when `qc.isMutating(...) > 0`; debounce ~300 ms.
- [x] **Midnight rollover.** `todayIso` per render (`W/pages/MealPlanPage/index.tsx:57`, `W/pages/ShoppingListPage/useWeekMeals.ts:17`). Use existing `S/hooks/useTodayIso.ts`.
- [x] **XLSX export** (`W/pages/MealPlanPage/helpers.ts:6-10`): bare `fetch`, no error toast, exports only first month of the visible range.
- [x] `useMealPlanStream` singleton keeps the first subscriber's `api` (`:9-25`). Low.

### Recipes
- [x] **Stale draft overwrites newer recipe.** `W/components/RecipeDetailModal/index.tsx:205-216` seeds draft only on id/mode change; `useRecipeEditLock.ts:172` takes latest `edit_version` → save passes version check with old content. Fix: re-seed draft/taxonomy/notes in `onAcquired` (`:184`).
- [x] **Notes autosave**: no in-flight guard, rebuilds whole recipe from stale prop, silent failure (`useRecipeNotes.ts:113-133`). Add ref guard, `expected_edit_version`, error toast.
- [x] **Shopping add from detail marks added before success** (`useShoppingListActions.ts:121-126, 139-141`). `onError` → unmark + toast.
- [x] **Bulk add-to-list duplicates on retry** — new UUIDs every call (`W/pages/RecipesPage/RecipeActions/useAddRecipesToList.ts:380-384`). Reuse the attempt-ref pattern from `AddToListPopover/useAddSelected.ts:26-31`.
- [x] **Wake lock never re-acquired** after tab switch (`useScreenWakeLock.ts:254-272`, `CookMode.tsx:165-181`). Listen for `release`, re-request on visible, one shared hook.
- [x] `key={index}` on removable lists: `EditIngredients.tsx:168`, `EditSteps.tsx:92`. Stable draft ids.

### Auth / timers / misc
- [x] **Timer leaks**: 5 s removal `setTimeout` not cleared; `Notification.requestPermission()` on every start (`W/context/TimerContext.tsx:272, 361`).
- [x] **Service-worker navigation not validated.** `apps/web/public/sw.js:2-3` `clients.openWindow(url)` and `W/main.tsx:15-18` `window.location.href = event.data.url`. Validate same-origin / `isSafeReturnPath`, navigate via router.
- [x] **Delete account half-state** if `logout()` throws after delete (`W/pages/SettingsPage/desktop/DeleteAccountModal.tsx:80-110`) — `try/finally` clearing local state.
- [x] **Logout on network error** looks successful but the server session survives (`S/api/auth.ts:230-236`). Surface failure.
- [x] **VerifyPage**: "use different email" not blocked during in-flight verify (`W/pages/VerifyPage.tsx:101-112, 139-146`).
- [x] Cross-tab logout not synchronized (low).
- [x] `CookMode.tsx:~125` localStorage without try/catch in initializer (private mode).

---

## 4. Repeat-tap safety and confirmations (project rule)

- [x] **ManageHouseholdModal (phone)** `W/pages/SettingsPage/ManageHouseholdModal.tsx:147-236`: no ref guards on save / invite (two emails) / rotate code / leave / remove; no confirmation for leave/remove; `handleLeave` never calls `refreshUser()`. Reuse desktop `LeaveHouseholdModal` + `busyRef`.
- [x] **Remove member (desktop)** no confirmation, state-only guard (`desktop/HouseholdMembersCard.tsx:25-44, 60-75`).
- [x] **Rotate invite code** no confirmation; clipboard failures swallowed (`desktop/HouseholdInviteCard.tsx:56-83, 114-116`).
- [x] **Invitations accept/decline** state-only guard (`InvitationsSection.tsx:73-96`).
- [x] **Household switch / login in context** no in-flight guard (`W/context/AuthContext.tsx:125-132`, `W/context/HouseholdContext.tsx:68-73`); out-of-order responses → wrong active household.
- [x] **Phone logout** no ref guard (`W/pages/SettingsPage/PhoneLayout.tsx:67-71`); `AccountMenu` never resets `loggingOutRef` on failure (`W/components/Sidebar/AccountMenu/index.tsx:64-69`).
- [x] **Favourite star on list**: no per-id in-flight guard, silent catch, spreads stale recipe into cache (`W/pages/RecipesPage/useFavouriteOverrides.ts`).
- [x] **AssignToMealPlanModal** 500 ms window after success allows a second add; timeout not cleared (`W/components/AssignToMealPlanModal.tsx:198-222, 298`).
- [x] **PublicRecipePage add** no catch (unhandled rejection, no toast), state-only guard (`W/pages/PublicRecipePage.tsx:46-55`).
- [x] **Share dialog** creates a new share each tap instead of reusing `shareUrl`; `AbortError` shown as error (`ShareRecipeDialog.tsx:163-181`). iOS clipboard after `await` fails (`useShareRecipeLink.ts:278-281`).
- [x] **Modals closable mid-request**: Change Password / Change Email / ManageHousehold lack `isDismissable={!busy}`; no resend cooldown for email codes (`ChangePasswordModal.tsx:67-70`, `DeleteAccountModal.tsx`).
- [x] **Thumbnail upload**: no type/size check, silent failure, second file not guarded (`useThumbnailUpload.ts:68-77`).

---

## 5. Smaller security / privacy items

- [x] **Email enumeration on register**: `ACCOUNT_EXISTS` shown (`W/pages/RegisterPage.tsx:13, 60-66`). Return the same "check your email" response for both cases (as code login does). Raw server `err.message` rendered in Login/Register (`LoginPage.tsx:45, 66-72`, `RegisterPage.tsx:148`) — map to fixed strings.
- [x] **PII to Sentry**: `Sentry.setUser({ id, email })` and `useSentryUser: { email }` (`W/context/AuthContext.tsx:27`, `W/lib/sentry.ts:24-27`), initialized without consent. Send `{ id }` only; decide on consent.
- [x] **Google sign-in without nonce** (`W/components/GoogleSignInButton.tsx:63-72`); poll `setTimeout` not cleared.
- [x] **Upload validation**: CSV import (`W/pages/SettingsPage/useDataTransfer.ts:30-57`) and photo import (`W/components/AddRecipeModal/ImportPhotoPanel.tsx:22-25, 84-87`, base64 in JSON at `index.tsx:169-181`) — check type and size, downscale photos to ~2000 px.
- [x] **nginx container**: runs as root, image not pinned by digest (`apps/web/Dockerfile`). Use `nginx-unprivileged`.
- [x] Mixpanel token hardcoded in `.github/workflows/deploy-web.yml:56` — move to `vars.VITE_MIXPANEL_TOKEN` (not a secret; consistency).

---

## 6. Accessibility bugs

- [x] `W/pages/RecipesPage/RecipeCard.tsx:42-47, 60-67`: Enter/Space on star or menu bubbles to the card and opens the recipe (missing `e.target !== e.currentTarget`); `RecipeCardTag` is `role=button` inside `role=button`. (already fixed by earlier refactor: card uses a stretched title button, no tabIndex divs)
- [x] `RecipeRow/index.tsx:119-131`, `RecipeGridCard.tsx:134-142`: `tabIndex=0` divs without role; Space handling inconsistent. (already fixed by earlier refactor: card uses a stretched title button, no tabIndex divs)

---

## 7. Hygiene / tooling

- [x] Remove leftover `console.log` in `W/components/AppShell/PublicRecipeOverlay/index.tsx:164-166`.
- [x] Delete unused `W/pages/RecipesPage/useOpenRecipeFromQuery.ts`.
- [x] Remove unused `@lottiefiles/dotlottie-react` + `public/animations/dinner-with-family.lottie`; move `@sentry/vite-plugin`, `@tailwindcss/vite` to devDependencies; delete stray `apps/web/package-lock.json`.
- [x] Reuse `recipesPage` element instead of duplicating it in `RoutedAppShell/index.tsx:186-190`.
- [x] Manifest: icons are `maskable` only; add `any` icons, `id`, `scope`, real `theme_color` (`apps/web/public/manifest.json:9-18`).
- [x] CI (`deploy-web.yml`): add `pnpm --filter web lint` and `test:i18n`.
- [x] ESLint: re-enable `react-hooks/set-state-in-effect` as warn (`apps/web/eslint.config.js:29`), `exhaustive-deps` as error in CI; consider `jsx-a11y`, `no-console`. (jsx-a11y added at recommended severity; all warnings resolved, lint at 0)
- [x] tsconfig: consider `noUncheckedIndexedAccess`, `noFallthroughCasesInSwitch`, `noUnused*`; add `tsconfig.node.json` for `vite.config.ts`. (noUncheckedIndexedAccess enabled, 104 errors fixed)

---

## Already fine (no action)

httpOnly cookie auth (no token in localStorage); `isSafeReturnPath` blocks open redirects; no `dangerouslySetInnerHTML`; print helpers escape content; `window.open` / `target=_blank` carry `noopener`; logout clears the React Query cache; SSE hub has cleanup, backoff and watchdog; ref guards on login / register / verify / import / delete / bulk delete / move-household / add-to-list popover; semantic search debounced and abortable; Mixpanel opted out by default until consent; image `src` goes through `proxyUrl`; week math is DST-safe; deps current (React 19, react-router 7.17, Vite 6, Sentry 10).

---
---

# Round 2 (2026-12-16)

Second review round with new angles: API authorization, resilience/UI states, mobile UX/CSS/a11y, i18n, types/contracts. Nothing below repeats Round 1. `A` = `services/api/src/api`.

## R2-1. Fix first

- [x] **Any member can unlink a shared recipe from other households or delete it (verified).** `A/routes/recipes/set_households.py:47` deletes *all* link rows, then re-links only the caller's targets. A member of B sends `[]` → recipe disappears from A; with no author, `delete_orphan_recipes` destroys it. Fix: only delete links for households the caller belongs to; diff against that subset.
- [x] **Removed member rejoins with the old invite code (verified).** `A/routes/households/remove_member.py` doesn't rotate `invite_code` (visible to every member). Fix: rotate inside `remove_member` (and on leave); optional block-list checked in `join`/`accept_invitation`.
- [x] **Live streams keep flowing after removal / leave / account delete / logout.** `A/routes/events.py:48-96` and `recipes|meal_plan|shopping_list/stream.py`, `imports/job_events.py` check membership once at connect. Fix: re-check membership ~60 s in the loop or push a `kick` and cancel the user's subscriptions on detach; cap concurrent streams per user.
- [x] **Sessions never revoked; cookie renews forever.** `A/auth_cookie.py:18-23, 55-78`, `A/users.py:113, 132-137`; `password_changed_at` written but never read; logout only clears the cookie; renewal has no absolute cap; login also returns a 30-day bearer `access_token` to the web. Fix: `token_version`/`sessions_valid_after` checked in the strategy, bumped on password/email change, Google disconnect, "log out everywhere"; absolute 30-day cap; stop returning `access_token` to cookie clients. (token_version + 30-day cap + logout-all; access_token only returned to non-browser clients)
- [x] **SSRF DNS-rebinding gap.** `A/services/extraction_v2/sources.py:313-332` validates via `getaddrinfo`, then httpx resolves again (`routes/proxy.py:73,159`, `image_fetch.py`, `production.py`, `transcription.py`). Fix: resolve once and connect to the validated IP (custom transport / re-validate at connect). Also check whether the renderer (`services/renderer/server.mjs`) blocks private-network subresources (unconfirmed). (safe_http pinning incl. proxied requests; renderer already blocked private addresses)
- [x] **A 5xx on `/api/users/me` logs the user out (verified).** `S/api/auth.ts:~240` `if (!res.ok) return null`. Deploy restart → 502 → redirect to login; `refreshUser()` after household switch / invite accept → kicked out; `login()` "succeeds" then shows login again. Fix: null only on 401, throw `ApiError` otherwise; keep previous user on refresh failure; startup shows "can't reach server, retry". (Mobile uses the same function.) (done in section 1)
- [x] **Failed households query shows "create or join a household" (verified).** `W/components/HouseholdGate.tsx:231-232` ignores `isHouseholdsError` → existing member may create a duplicate household. Fix: retry state when `isHouseholdsError && households.length === 0`.
- [x] **Failed recipes query shows "No recipes yet".** `W/components/AppShell/index.tsx:32` drops `error`; `RecipesPage/index.tsx:300` shows empty-state CTA. Same for stats/preferences. Fix: pass `error`/`refetch` down, render error panel with Retry; keep stale data on refetch failure.
- [x] **Missing translation key shown raw (verified).** `W/pages/CompleteProfilePage.tsx:103` `t('auth.termsNotice')` — key absent in all 7 locales. Add it (or remove), plus a CI check that every literal `t('…')` key exists in `en`. (key no longer used; added i18n key-existence test)
- [x] **Shopping rows block touch scrolling (verified on `WebItemRow`).** `W/pages/ShoppingListPage/WebItemRow/index.tsx:186` `touch-none` + drag listeners on the full row; `SortableItemRow/index.tsx:229` similar; bare `PointerSensor` (`useShoppingDrag.ts:43`). Fix: dedicated drag handle, or `MouseSensor` + `TouchSensor({ delay: 200, tolerance: 8 })`; `touch-none` only on the handle. (MouseSensor + TouchSensor 200ms delay)

## R2-2. API security & abuse

- [x] **Invites are an unlimited email relay with attacker text.** `A/routes/households/invite.py:18-24`: any member, no `EmailStr`, no rate limit, household name/nickname in subject/body; responses leak existence ("already a member", "invitation pending", push to known users). Fix: `EmailStr`, admin-only or per-user/household rate limits, identical responses, no free text in subject. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] **No size limits on request models / body.** `A/models.py` `RecipeSaveRequest` (583-598), `SaveComponent` (530-560), `ShoppingListItemsCreate/Update` (924-942), `HouseholdUpdate`, `CompleteSignupRequest`, `InviteRequest`, `JoinRequest`, `ImportJobCreate.input: dict` (1093). Oversized `Household.name`/`User.nickname` → DB error → 500. Fix: `Field(max_length=…)` + list caps everywhere, body-size middleware (~1 MB, larger for images/CSV), Caddy `request_body max_size`. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] **Quotas only apply to the showcase user.** `A/showcase_limits.py:56-60`; imports (only 20 active cap), semantic search (Gemini per query), substitutes, 15 MB R2 uploads; free signup with no captcha. Fix: per-user + per-IP buckets for all users, daily import/upload caps, throttle code requests. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] **CSV import skips recipe validation.** `A/routes/recipes/import_many.py:99-112` stores `json.loads(row["components"])` as-is (bypasses `SaveComponent`; arbitrary `ingredient_links`, `thumbnail_url`). Fix: validate per row with `SaveComponent`, cap title, http(s)-only thumbnails / no foreign R2 keys. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] **Spreadsheet formula injection.** `A/routes/export/meal_plan_xlsx.py:61`, `A/routes/recipes/export.py:40-49`. Fix: prefix cells starting with `= + - @ \t \r` with `'` (or force string type). (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] **Google "Disconnect" doesn't disconnect.** `A/routes/google_auth.py:63-67` signs in by email regardless of `google_account`. Fix: reject when `google_account` is false (or require a code), or drop the disconnect UI. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] **Public shares can't be revoked; payload leaks internals.** `A/routes/recipes/public_share.py:27-60` (no delete route); `public_recipes/get.py` returns `linked_recipe_ids` and `source_notes`. Fix: `DELETE /recipes/{id}/public-share`, delete shares when the recipe loses all households, strip internal fields. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] **Image proxy open to any signed-in user, unlimited.** `A/routes/proxy.py:58-69, 155-176`: 20 MB, HEAD+GET per request, `immutable` 1-year cache. Fix: per-user/IP rate limit, shorter cache for non-R2. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)
- [x] Low: join-code limiter per user id only, in memory (`households/join.py:17-35`) → add per-IP, constant-time compare, optional expiry. Admin governance: admins can remove admins/creator, no demote (`remove_member.py:22`, `promote_member.py`). Existence oracles: 409 on foreign shopping UUID (`shopping_list/add_items.py:23-37`), 403 vs 404 on recipe delete. Login lockout DoS keyed by username only (`login_limits.py:36-52`) → key by (IP, username). Cookie → `__Host-pk_auth`. Signup-code compare not constant-time (`signup/common.py:94`, `auth/verify_code.py`). `_parse_month` 500 on invalid month (`export/common.py:15-21`). No pagination on `recipes/list_all.py`. (open to members, 10/h per user + 30/day per household, identical responses, fixed subject)

## R2-3. Resilience & UI states

- [x] **No error boundaries around pages / modals / CookMode → crash loop.** Only root (`main.tsx:24`), sidebar, `RecipePreview`, `RecipesPage:371`. Root fallback just reloads (`ErrorBoundary.tsx:28`) → same URL crashes again. Fix: `RegionErrorBoundary` per page and route overlay with "Back to recipes"; root fallback navigates to `/` before reload; `resetKeys` on pathname / `recipeId` (`RegionErrorBoundary.tsx:33`).
- [x] **401 mid-session discards open drafts silently.** `W/context/AuthContext.tsx:96-101` unmounts everything, no toast. Fix: "session expired" state / re-auth modal, persist recipe-edit drafts to sessionStorage, at least a toast.
- [x] **Offline mutations hang forever.** Default `networkMode: 'online'` pauses mutations; `isPending` stays true, repeat-tap guards never release. Fix: `mutations.networkMode: 'always'` or offline banner via `onlineManager`; global `MutationCache.onError` toast. (networkMode: always + opt-in meta.errorToast)
- [x] **Meal plan has no error state.** `W/pages/MealPlanPage/useWeekEntries.ts:31` drops `error` → empty plan → duplicates. **Phone shopping layout has no error state** (`ShoppingListPage/PhoneLayout/index.tsx:58`; desktop has `DesktopError`).
- [x] **Don't retry 4xx.** `retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 2`.
- [x] **~25 API functions throw bare `Error` without status** (`S/api/mealPlan.ts` 8, `households.ts` 6, `recipes.ts` 5, `preferences.ts` 4, `auth.ts` 5, `shoppingList.ts` 1). Fix: `throwOnError(res, msg)` everywhere.
- [x] **Unhandled rejections**: `RecipeDetailModal/PopupRelatedSection.tsx:38`, `RelatedRecipesSection.tsx:54, 104` (`void save.mutateAsync(...).then` no catch); `TimerContext.tsx:300` `s.release()` no catch. (already handled / RelatedRecipesSection no longer exists)
- [x] **`rawFetch` ignores an already-aborted signal** (`S/api/core.ts:72-73`). `if (init.signal?.aborted) controller.abort()`.
- [x] **20 s timeout for uploads / photo-import enqueue** (`S/api/recipes.ts:~330` `uploadThumbnail`, `S/api/imports.ts` `enqueueImportJob`) → "Unable to connect" on mobile. Pass ~120 s; throw a distinct timeout error. **Timeouts filtered out of Sentry** by the `AbortError` regex (`W/api/client.ts:33-34`) → tag them.
- [x] **Export downloads use bare `fetch`** (`W/api/client.ts:~102-108` `exportRecipes`): no 401 handling, no timeout, English "Export failed"; `revokeObjectURL` right after `click()` can cancel the download in Safari/Firefox → defer ~1 s. (XLSX already listed in Round 1.)
- [x] **Bulk endpoints cap at 500 ids; web never chunks (verified).** `A/models.py:704`; select-all in `BulkBar` sends the full array (`S/api/recipes.ts` delete/add/move) → 422 for libraries > 500. Chunk in the shared API functions.
- [x] **SSE**: household switch only restarts the stream via the import-jobs `scopeKey` coupling (`S/utils/liveEventHub.ts:~97`, `W/components/AppShell/index.tsx:42-46`) → add explicit `restart()` on switch. Listener exceptions swallowed with parse errors (`S/api/live.ts:83-88`; `JSON.parse('null')` too) → separate parse vs handler errors, report handler errors. Backoff resets on connect, not on first frame (`live.ts:66`); no `online`/`visibilitychange` reconnect (`:46-47`); 403/404 retried forever.
- [x] **Unknown routes render the recipe library** (`RoutedAppShell:256-259` `path="*"`). Add NotFound or redirect. (NotFound page)
- [x] **Invalid share link vs network error indistinguishable** (`W/pages/PublicRecipePage.tsx:74`, `retry: false`). 404/410 → unavailable; else error + Retry.
- [x] **`crypto.randomUUID()` at module load** (`W/routing/RouteNavigationContext.tsx:44`, `AddRecipeModal/index.tsx:150`, shopping) → white screen on LAN http dev / Safari < 15.4. Use a v4-format fallback generator (`S/utils/randomId.ts` returns non-UUID; server expects `uuid.UUID`).
- [x] **Unguarded localStorage can blank the app** (blocked/full storage): `TimerContext.tsx:148, 217, 340`, `CookingModeContext.tsx:27, 32`, `CookMode.tsx:126, 137, 190`, `AuthContext.tsx:75-79, 162, 191`. Shared `safeStorage` wrapper. Unchecked `JSON.parse` shapes: `CookMode.tsx:108-113` (stored `null` permanently crashes cook mode for that recipe), `TimerContext.tsx:159`, `AuthContext.tsx:78` → type guards. `cook-mode:<id>` keys never pruned (`CookMode.tsx:137`).
- [x] **`useRecipeServingPreference` freezes/desyncs** (`S/hooks/usePreferences.ts:52-92`): pending ref not keyed by recipe, never cleared when `recipeId` undefined, failure swallowed.
- [x] **`updatePreferences` accepts fields the server ignores** (`S/api/preferences.ts:15`; `recipe_serving_overrides`, `dish_type_tile_overrides`, `checks_queued` merged optimistically then dropped); overlapping updates can restore a stale snapshot. Narrow the type, roll back per field.
- [x] Low: 5xx never reported client-side (add `QueryCache`/`MutationCache` `onError` → Sentry for `status >= 500`); use React 19 `createRoot` `onUncaughtError: Sentry.reactErrorHandler()`; add `vite:preloadError` reload-once handler once code splitting lands; "still trying to connect…" after ~8 s on startup; breadcrumb for malformed SSE; `S/hooks/useRecipes.ts` `remove`/`removeMany`/`dismissIssue` write `[]` into an unloaded cache; duplicate `useRecipes().dismissIssue` vs `useDismissRecipeIssue`. (preloadError handler already present; [] cache write already fixed; duplicate dismissIssue removed)

## R2-4. Mobile UX, CSS, accessibility

- [x] **Full HeroUI stylesheet imported (verified) → most of the 508 KB CSS.** `W/index.css:1` `@import '@heroui/react/styles'`; app uses ~10 components. Import `@heroui/styles/base`, the default theme, and only used component CSS; re-check variable remaps.
- [x] **iOS input zoom (< 16px inputs)**: `ShoppingListPage/AddBar/index.tsx:52`, `AddRecipeModal/AddRecipeLinkField.tsx:63`, `RecipesPage/RecipeSearch/index.tsx:132`, `MealPlanPage/SidePanel/Picker/SearchField.tsx:20`, `HouseholdGate.tsx:257`, `SettingsPage/desktop/ModalTextField.tsx:21`, `ManageHouseholdModal.tsx:253, 331`, `AddRecipeModal/AddRecipeLibrary.tsx:86`, `ShareRecipeDialog.tsx:75` → `text-base md:text-sm`.
- [x] **Keyboard covers fixed bottom add bar** (`ShoppingListPage/AddItemRow/index.tsx:54`); viewport lacks `interactive-widget=resizes-content` (`index.html:5`). Use `visualViewport` to reposition / hide nav.
- [x] **No per-route `document.title` (verified) and no focus move / announcement on route change** (`PageTransition`). `useDocumentTitle(t(...))` per page + focus `h1` / live region.
- [x] **Meal plan drag-and-drop is HTML5 `draggable`** (`DishChip.tsx:76`, `Picker/RecipeRow.tsx:49`) → no touch, no keyboard. Ensure a "Move to day…" menu path. Shopping keyboard reorder across aisles likely broken (`useShoppingDrag.ts:46, 80-100`); add dnd-kit `announcements`.
- [x] **Form errors not announced/linked**: only one `aria-invalid` in src. `Auth/AuthTextField:52`, `HouseholdGate.tsx:221`, `ShareRecipeDialog.tsx:68`, `ModalTextField.tsx:21`. Error prop → `aria-invalid`, `aria-describedby`, `role="alert"`.
- [x] **ShareRecipeDialog is a hand-built dialog** (`ShareRecipeDialog.tsx:56-66`): no focus trap/restore, Escape, scroll lock, backdrop close → rebuild on HeroUI `Modal`. `RouteMessage/index.tsx:26` `aria-live` on a dialog → move to `role="alert"` child.
- [x] **Toasts cover bottom nav / add bar / undo** (`App.tsx:50` `placement="bottom"`). Offset by nav height + safe area on phones, or top placement.
- [x] **No `overscroll-behavior`** → pull-to-refresh / scroll chaining in CookMode (`CookMode.tsx:198`), recipe sheet, picker sheets can reload mid-edit. `overscroll-behavior: contain` on overlay scrollers.
- [x] **`100vh` / `min-h-screen` / `w-screen` on iOS**: `HouseholdGate.tsx:235`, `App.tsx:34`, `RoutedAppShell/index.tsx:186`, `ProtectedRoute.tsx:14`, `ErrorBoundary.tsx:42`, `PublicRecipePage.tsx:59, 70, 76`, `AddRecipeModal/index.tsx:259` → `dvh`/`svh`, `w-full`.
- [x] **Backdrop blur on large/scrolling surfaces**: `PageHeader.tsx:23`, `BottomNav.tsx:83`, `RecipesPage/RecipesHeader/index.tsx:30`, `SortFilterCard/index.tsx:60`, `ContextMenuPanel:55`, `GetAppScreen/index.tsx:137`. Drop on header/nav/full dialogs.
- [x] **Layout animations**: framer-motion `width` on recipe list (`RecipesPage/index.tsx:259`) → transform / grid columns. GSAP page transition can leave a `transform` on interrupted tweens and detach `position: fixed` children (`PageTransition/index.tsx:~44`); `HouseholdGate.tsx:45-77` GSAP has no reduced-motion → `gsap.matchMedia()`. Audit `AnimatePresence` users outside `PopupSurface` (`AddRecipeModal`).
- [x] **Hover-only row actions unreachable on touch** (RecipeRow, WebItemRow `group-hover`) → `pointer-coarse:opacity-100` / `focus-within`. **Long-press context menu** doesn't fire on iOS (`onContextMenu` on RecipeRow:130, RecipeCard:65, RecipeGridCard:91, DishChip:79, WebAisleCard:107, WebItemRow:152) → long-press handler or visible "⋯" on phones; `-webkit-touch-callout: none`. (note: shopping rows show ⋯ on coarse pointers instead of long-press; DishChip long-press skipped because tapping opens its menu)
- [x] **Low contrast tokens**: `--color-ink-placeholder #a39a92` (~2.7:1) and `--color-ink-tertiary #7d746d` (~4.3:1) used for readable text (`index.css:364-365`). Darken; stop using placeholder token for text.
- [x] **PageHeader**: two `<h1>`s, one inside the household switcher button (`PageHeader.tsx:45, 58`). One `h1` outside the button; switcher gets its own `aria-label`.
- [x] **Hardcoded colours without dark variants**: `RecipeGridCard.tsx:138`, `BuyAgainCard:13`, `HouseholdGate.tsx:32-33`, `RecipeViewLayout.tsx:443`, `ImportPhotoPanel.tsx:66`, `RecipeIngredientsSheet:45`, `EditIdentity.tsx:86`, `ShareRecipeDialog:61`, `PickerSheet:28` → tokens. (note: scrim gradients kept as theme-independent overlays)
- [x] Low: static inline styles (`PageHeader.tsx:26-33` safe-area padding, `AddBar:53-56`); missing hover/focus-visible/cursor-pointer (`RouteMessage:33-45`, `ShareRecipeDialog:92-100`, `RecipeHeroSection:189`, `RecipeViewLayout:443`, `RelatedRecipesSection.tsx:60`); missing labels (`ManageHouseholdModal.tsx:253, 331`, `AddRecipeLibrary.tsx:86`); touch targets < 44px (`RelatedRecipesSection.tsx:60`, RecipeSearch clear `index.tsx:140`); no `<main>` landmark or skip link in the app shell; `theme-color` meta not updated on runtime theme change, theme boot script should be `head-prepend` (`vite/themeBootPlugin.ts`); confirm FeatureOrbit doesn't mount on phones (`AuthLayout/index.tsx:11`).

## R2-5. Internationalization

- [x] **New accounts switch to English after sign-up/login.** Server default `language='en'` (`A/models.py:814`, `main.py:117`); `AppShell/index.tsx:48-50` applies it; nothing seeds it from the browsing language. Fix: PATCH preferences with `resolveSupportedLocale(i18n.language)` on first login, or accept locale at signup. _Done: first login seeds `language` and the locale's `week_start_day` (`useSeedLanguagePreference`). Existing users keep their stored `'en'`._
- [x] **Timer notifications hardcoded English** (`W/context/TimerContext.tsx:~134, 141-143`). Add keys in all 7 locales.
- [x] **Timer detection misses es/pt/fr/it units and mis-parses decimals (verified units).** `S/utils/timerUtils.ts:8-16`: no `minutos|minuti|segundos|secondes|secondi|ore`; "1,5 Stunden" → 5 h, "0.5 hours" → 5 h. Add units + `(?<![\d.,])` lookbehind / decimal support.
- [x] **`<html lang>` never updated** (`index.html:2` `lang="en"`); print windows have no `lang`. Set on `languageChanged`.
- [x] **Search ignores diacritics** ("zurek" ≠ "Żurek"): `RecipeSearch/useRecipeSearch.ts:15`, `RecipeSearch/helpers.ts:72, 88`, `Picker/usePickerBrowse.ts:23, 71`, `AddRecipeLibrary.tsx:68`. One shared `foldForSearch` (NFD + ł/ß/œ/æ), reuse `aisles.ts:29` logic.
- [x] **Sorting uses browser locale, not app language** (`S/taxonomy/sort.ts:53`, `S/utils/ingredientUtils.ts:258`). Cached `Intl.Collator(i18n.language, …)`.
- [x] **API errors always English** — `throwOnError` always yields an `Error` with English text, so `err instanceof Error ? err.message : t(...)` never translates (`AddRecipeModal/index.tsx:127, 162, 230`, `RecipeDetailModal/index.tsx:268`, `HouseholdGate.tsx:195, 219`, `ShareRecipeDialog.tsx:38`, `CompleteProfilePage.tsx:45`, `LoginPage.tsx:89`, `RegisterPage.tsx:50`, `useDataTransfer.ts:25, 35, 66`; `S/api/core.ts:28-29, 138-163`). Fix: `ApiError` with stable `code` + one `errorMessage(err, t, fallbackKey)` helper.
- [x] **Unit pluralization incomplete and duplicated**: only piece/cl/sprig/leaf/sheet have plurals ("3 clove", "2 ząbek"); same list copied in `CookMode.tsx:~86-90`, `ViewComponent.tsx:66-70`, `UnifiedIngredientList.tsx:74-78`, `useUnifiedIngredients.ts:49-53`, `PreviewIngredients.tsx:29-33`, `ShoppingItemPreview.tsx:14`. Shared `translateUnit(t, unit, qty)` + plural keys for all units in 7 locales.
- [x] **Converted quantities always use "."** (`S/utils/unitConversions.ts:82`, `S/utils/statedEquivalents.ts:167`, `ingredientScaling.ts:105, 126`). Locale-derived separator.
- [x] **XLSX meal-plan export English-only and Monday-only** (`A/routes/export/common.py:12, 55-58`, `meal_plan_xlsx.py:38`). Pass `lang` + `week_start`.
- [x] **Hardcoded English strings**: `CookMode.tsx:238, 245`, `StepTimerChip.tsx:66`, `NetworkImage.tsx:74`, `NoRecipesEmptyState.tsx:48-62, ~95`.
- [x] **Region-coded language breaks matching** (`pt-BR`, `en-US`): `LanguageSwitcher.tsx:29`, `PreferencesCard.tsx:121`, `PreferencesSection.tsx:79`, `AuthContext.tsx:35, 156`. Use `resolvedLanguage` or `load: 'languageOnly'`.
- [x] Low: `ShareRecipeDialog.tsx:85` date without locale; `formatDurationLabel` hardcoded "1h 20m" (`S/utils/timerUtils.ts:66-73`); sentence fragments concatenated (`AllergenSwapPopover.tsx:137, 235-239`, `BulkBar/index.tsx:68`); `formatWeekRange` hand-built (`MealPlanPage/weekUtils.ts:~43-47`) → `Intl.DateTimeFormat#formatRange`; hardcoded "kcal"/"g" and no number formatting (`Picker/RecipeRow.tsx:41`, `RecipePreview/helpers.ts:47`); week start defaults to Monday for all locales (`AssignToMealPlanModal.tsx:156`, `MealPlanPage/index.tsx:56`); German text likely overflows fixed `w-[660px]` BulkBar (unverified). _Done, except: the PDF meal-plan export is still English/Monday-only (follow-up); BulkBar German overflow was not browser-tested._

## R2-6. Tooling / dead code

- [x] (already done: `pnpm --filter web lint` is 0 and runs in `deploy-web.yml`) `eslint src` currently fails with 3 auto-fixable errors (`AuthContext.tsx:65`, `RegisterPage.tsx:47`, `utils/imageUtils.ts:8`) — fix before adding lint to CI. `tsc -b` is clean.
- [x] (removed BrandLogo, CreepingProgressBar, useLocale, `@types/mixpanel-browser` (types bundled), `eslint-plugin-padding`, unused client.ts re-exports, and `export` on unused symbols/dead code; RecipeNotesSection/RelatedRecipesSection were already gone; kept exports used by tests/*.test.cjs, `@internationalized/date` (vite chunk rule), `public/sw.js`, packages/shared) Unused files (knip): `components/BrandLogo.tsx`, `components/CreepingProgressBar/index.tsx`, `RecipeDetailModal/RecipeNotesSection.tsx`, `RecipeDetailModal/RelatedRecipesSection.tsx`, `hooks/useLocale.ts`. Unused devDeps: `@types/mixpanel-browser`, `eslint-plugin-padding`. ~15 unused re-exports in `W/api/client.ts` and ~20 unused exports (run `npx knip` in `apps/web` for the list).

Round 2 confirmed fine: household scoping on recipes / shopping / meal plan / imports / edit locks / favourites; `/users/me` PATCH can't change email/password; reauth on email/password change and delete; code attempts capped atomically; Google `aud`/`iss`/`email_verified` checked; image proxy re-checks redirects with `nosniff` + sandbox CSP; share tokens `token_urlsafe(32)`; no stack traces in errors; locale files complete and consistent (incl. Polish plurals); TS ↔ pydantic contracts aligned; no `@ts-ignore`.
