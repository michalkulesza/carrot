# Shopping list edit lock: checkbox lock, release on background, expiry backstop

Status: done

## Context
When someone edits a shopping list item, other household members see it locked (presence lock via
`POST /api/shopping-list/presence`, 15 s TTL, 8 s client keepalive). Two problems:
1. The checkbox of a locked item still works for everyone else (mobile UI and the API toggle path).
2. If the editing user locks their phone, the item stays locked for others. iOS suspends JS timers, so
   keepalives stop and the server entry lapses after 15 s, but the expiry is only pruned lazily inside
   `get_presence()` and never broadcast, so other clients keep showing the lock until some unrelated
   presence event arrives.

## Decisions
- A locked item's checkbox is locked for everyone except the editor: not tappable, dimmed like the rest
  of the locked row, and VoiceOver reports it as disabled.
- Backend: `PATCH /api/shopping-list/{id}` with `completed` returns 409 while another user holds the lock
  (same backstop as text edits and delete).
- When the editing user's app goes to `background` (not `inactive`, so Control Center / notification
  shade don't end editing): save changed text first (they still hold the lock), then release the lock and
  close the editor. On return to the app nothing resumes.
- Server backstop: when a presence entry expires, the server broadcasts the updated presence to the
  scope, so a vanished editor (app killed, network lost) unlocks the item for others within about the
  TTL.

## Changes
### API (`services/api`)
- `routes/shopping_list.py` `update_item`: 409 when `body.completed is not None` and the item is locked by
  another user.
- `broadcaster.py`: when an entry is set, schedule an expiry check just after its TTL; if expired entries
  are pruned, publish `{"type": "presence", "users": ...}` to the scope. Repeated keepalives must not pile
  up duplicate publishes (one pending check per scope/user, rescheduled).
- Tests in `tests/test_shopping_list.py` (toggle 409) and a broadcaster expiry test.

### Mobile (`apps/mobile`)
- `components/ui/Checkbox.tsx`: optional `disabled` prop (no press, `accessibilityState.disabled`).
- `screens/ShoppingListScreen/ShoppingItemRow.tsx`: pass `disabled={locked}`, dim the checkbox.
- `screens/ShoppingListScreen/ItemTextEditor.tsx` (or `useItemEditing.ts`): on AppState `background`,
  commit the editor (saves changed text, releases the lock via `setEditing(null)`), close it. Idempotent
  with the existing blur/unmount commit (`endedRef`).

## Scope extension: every edit lock in the app
Locks found: the shopping list item presence lock (above) and the recipe edit lock
(`services/api/src/api/services/recipe_edit_locks.py`, `POST /api/recipes/{id}/edit-lock`, 15 s TTL, 5 s
client keepalive). Meal plan, households and settings have no edit locks.

### Recipe edit lock
- Backend: every recipe write that changes data the edit draft covers, or deletes the recipe, returns
  `409 recipe_locked` while another client holds the lock (today only `PUT /api/recipes/{id}` does).
  Per-user state (favourite) and household sharing are not blocked.
- Mobile: on AppState `background` while editing, keep edit mode and the draft but stop keepalives (the lock
  then lapses on its 15 s TTL; no timer is relied on while backgrounded). On return to `active`: within a 30 s
  grace period, silently re-acquire the lock and compare the server's `edit_version` with the one the edit
  started from; unchanged resumes editing, changed drops the draft and says so, a `recipe_locked` conflict
  falls back. After 30 s (or on that fallback) keep the dirty draft in memory, release the lock and leave edit
  mode; the next time the user taps Edit and gets the lock, restore the kept draft if `edit_version` is
  unchanged, otherwise drop it and say so. Today's re-acquire on `active` is replaced by this flow.
- Expiry backstop: the recipe lock is never shown live to others (they find out when they try to edit),
  so the lazy TTL check on each request is enough; no broadcast is needed.

### Web
- Shopping list checkbox respects `locked` (disabled, dimmed), matching mobile.
