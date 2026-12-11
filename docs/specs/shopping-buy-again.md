# Shopping list: "Buy again"

Status: in progress. Questions answered (see the end of this file).

## Goal

Add a collapsible **Buy again** card to the shopping list on mobile and web. It suggests the
items this household buys or adds most often. Tapping a suggestion adds it to its aisle.
The backend records what gets added and bought and serves the ranked suggestions.

## Design reference

Claude Design canvas "Carrot Mobile Design" › `project/Mobile - Shopping List.dc.html` ›
section "Buy again — collapsible" (also live in Mobile Screens › Shopping list). The web
variant is in `project/App - Shopping List.dc.html`. The design notes say the web card looks
the same as the mobile one.

- Placement: a card of its own directly **under the progress card**, above the first aisle.
  It uses the aisle card style (`#F7F5F2`, radius 20, margin 12/20).
- Header row (min-height 56): a 28px round badge (`#FCEBDD`) with an orange (`#A9521D`)
  refresh/repeat icon, the title "Buy again" (17/600), and a chevron that rotates 180° when open.
- **Collapsed by default.** Under the title, a one-line preview of the first few names
  (13px, `#6B625B`, ellipsised): "Milk, Bananas, Oat milk, Eggs…".
- Open: a hairline divider, the hint "What you buy most. Tap to add." (13px), then
  wrapping chips (h36, radius 18, white, 0.5px inset ring) shaped "**+** Name", with an
  orange "+". The design shows 9 chips.
- Tapping a chip adds the item to its aisle. The chip turns green (`#E7F4EC` bg, `#2F7D4F`
  text, "✓" glyph) and the item appears in that aisle with the progress count updated
  ("3 of 15" → "3 of 16").

## Backend

### Data: `shopping_item_events` (append-only log)

| column | type | notes |
|---|---|---|
| id | uuid pk | |
| household_id | uuid fk households, cascade | scope **(Q3)** |
| user_id | uuid fk users, cascade | who did it (kept for later per-user use) |
| item_id | uuid | the shopping_list_items id (no FK, since items get deleted) |
| name_key | varchar(200) | normalized name, see below |
| display_name | varchar(200) | the name as typed, with the quantity removed |
| category | varchar(32) | aisle at the time of the event |
| kind | varchar(16) | `added` / `bought` |
| created_at | timestamptz default now() | |

- Unique `(item_id, kind)`. One `added` and at most one `bought` row per list item, so
  repeated taps, retries, and tick → untick → tick never double-count. **(Q1)**
- Index `(household_id, created_at)`.
- Created by `Base.metadata.create_all` at startup, so no ALTER statement is needed.
- An event log lets us change the ranking or the time window later without a migration.
  The extra space is negligible.

### Writes (inside the existing endpoints, same transaction)

- `POST /shopping-list` (`add_items.py`): insert an `added` event for each **newly created**
  item. Items replayed idempotently are skipped. Use `ON CONFLICT DO NOTHING`.
- `PATCH /shopping-list/{id}` (`update_item.py`): when `completed` goes false → true, insert a
  `bought` event with `ON CONFLICT DO NOTHING`. Unticking leaves the event in place. **(Q1)**
- A text edit does not create a new event. **(Q1)**
- Shared helper `record_shopping_events(...)` in `services/shopping_list.py`.

### Name normalization (Python port of web `itemQuantity.ts`)

- New `api/shopping_item_names.py`: `strip_quantity(text)`, a port of `parseItemQuantity`
  (same regexes for numbers, fractions and multilingual units). Then
  `name_key = casefold(NFKC(name))` with whitespace collapsed.
- `display_name` is the stripped name with its first letter capitalised for the chip.
- "1 l milk", "Milk" and "milk " all become `milk`. Plurals and translations are not merged. **(Q8)**
- Tests share fixture strings with the TS parser so the two cannot drift apart.

### Read: `GET /shopping-list/buy-again` (new file `routes/shopping_list/buy_again.py`)

Registered before `/{item_id}`. Query `limit` (default 24, max 50). Clients request 24: they show 12 and keep 12 in reserve.

Ranking **(Q1, Q4)**, over events in the last **180 days** for the active household:
1. Group by `name_key`.
2. `score = bought_count * 2 + added_count`. Keep only keys with at least 2 events in total
   (one-off items are not "buy again").
3. Order by score desc, then last event desc.
4. Leave out keys that are currently on the list and not ticked **(Q6)**.
5. For each key return the most recent `display_name` and `category`.

Response: `[{ "name": "Milk", "category": "dairy_eggs", "count": 7 }]`.

### Backfill **(Q9)**

`scripts/backfill_shopping_item_events.py` turns the current `shopping_list_items` rows into
`added` events, plus `bought` events for rows already ticked. Dry run by default, `--apply`
to write. This gives existing households suggestions from day one.

## Frontend

### Shared (`packages/shared`)

- `api/shoppingList.ts`: `getBuyAgain(limit?)`.
- `hooks/useBuyAgain.ts`: React Query `['shopping-list', 'buy-again', householdId]`.
  Refetch when the screen gains focus and when the card opens. No refetch on every list
  snapshot.
- Tapping a chip uses the existing `addShoppingListItems` with a client UUID
  (`createShoppingListItemInput`), so the server already treats retries as idempotent.

### Chip behaviour and repeated taps

- The client fetches 24 suggestions and shows the first 12. The other 12 are a reserve.
- Tapping a chip adds the item: the name only, no quantity, in the suggestion's `category`
  (its last aisle). The chip disappears straight away and the next reserve suggestion fills
  the empty slot at the end.
- The client keeps a set of name keys already added during this visit. A tapped key can
  never be added twice, and each add uses its own client UUID, so the server treats retries
  as idempotent. Rapid taps on the same chip send a single request.
- Suggestions whose name matches an unticked item already on the list are hidden on the
  client as well, so they disappear as soon as a live snapshot arrives. The server does the
  same filtering.
- If the add fails, the chip comes back in its slot and the existing save-failed alert shows.
- When fewer than 12 are left, show what remains. The card hides when nothing is left.
- The client computes name keys with the shared TS normalizer
  (`packages/shared/src/utils/shoppingItemName.ts`), which matches the Python one.

### Mobile (`apps/mobile/src/screens/ShoppingListScreen/`)

- New `BuyAgainCard.tsx` (and `BuyAgainChip.tsx`) rendered right after `ProgressCard`.
- Expand and collapse use the same height animation as aisle cards. Respect reduced motion.
- Fire `lightHaptic` on each chip tap. Chips are `accessibilityRole="button"` with the label "Add Milk".
- Hidden when the suggestion list is empty. **(Q10)** says whether it also shows on the
  empty-list state.
- Collapsed state **(Q2)**.

### Web (`apps/web/src/pages/ShoppingListPage/`)

Design: `App - Shopping List.dc.html`. On web the card is **not collapsible**. In the design it
sits in a right-hand column under "For this week's meals". The web page has no right column
yet, so it goes directly under the progress/add area, above the aisle grid, and also shows
when the list is empty.
- The card is white, radius 20, with the standard card shadow and padding 16.
- Title "Buy again" (16px bold). Hint "What you buy most. Click to add." (12.5px, `#6B625B`,
  -6px top margin).
- Chips wrap with a 6px gap. Each chip is h30, padding 0 11, radius 15, 13px/600, bg `#F7F5F2`,
  text `#26201C`, with a "+" (800 weight, `#CF6528`) before the name. Use dark-mode tokens like
  the existing cards.
- New component `BuyAgainCard/index.tsx`. Uses the shared hook and the same 12 + 12 reserve
  logic as mobile.

### Strings (all 7 locales: en, pl, de, fr, es, it, pt)

`shoppingList.buyAgain.title` "Buy again", `.hint` "What you buy most. Tap to add." (mobile), `.hintWeb` "What you buy most. Click to add.",
`.addChip` "Add {{name}}".

## Tests

- API: normalization table; events written once under duplicate POSTs and repeated
  tick/untick; ranking and exclusion of items still on the list; household isolation;
  endpoint order (`/buy-again` is not caught by `/{item_id}`).
- Web/mobile: chip optimistic state, double tap sends a single request, failure rolls back.

## Decisions (answered 2026-12-11)

1. Track both events. A tick counts once per list item. score = bought*2 + added. Text edits don't count.
2. Collapsed every time the screen opens. The open state lasts only for the current visit.
3. Household scope. user_id is stored for later use.
4. 180-day window, minimum 2 events, ties broken by most recent event.
5. Fetch 24, show 12, keep 12 in reserve.
6. Hide items that are on the list and not ticked yet.
7. A tap adds the name only, in the last aisle. The chip disappears and a reserve chip replaces it. No duplicates on rapid taps.
8. Merge only case, spacing and quantity.
9. A backfill script seeds events from existing list rows.
10. Show the card on the empty list too. Hide it only when there are no suggestions.
11. Recipe-added items count.
12. No "Don't suggest" in v1.
13. Web gets the same card, under the progress card.
