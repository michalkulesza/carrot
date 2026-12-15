# Web redesign: Shopping list page

Status: ◐ implemented, browser check pending · Branch: `web-redesign` · Status legend: ☐ todo · ◐ in progress · ☑ done

## Context

Implements the redesigned desktop Shopping page from the claude.ai design project
(artifact `QoRQGAvyX7tzj94kmzCZ1a`, canvas **App – Shopping List**, picked option "S2+ —
cards + meals checklist + Buy again"). The app shell (sidebar, dark mode, context menus) is already
built by [web-recipes-redesign.md](web-recipes-redesign.md); reuse its components and tokens.

Current page: `apps/web/src/pages/ShoppingListPage/` (AisleCard, AddItemRow, BuyAgainCard,
EmptyState, PresenceBar, SortableItemRow, aisleKeywords.ts, aisles.ts). Rework it rather than
starting over.

## Decisions

| Topic | Decision |
| --- | --- |
| Scope | Web only. Backend changes must stay backward compatible so the mobile app keeps working unchanged. |
| Aisles | Keep the current categories (`produce, pantry, dairy_eggs, meat_seafood, frozen, other`). The design's Bakery / Household aisles are **not** added. |
| Recipe chip on items | Not built (no "Chicken curry" chip, no "Open recipe" menu item, no `recipe_id` column). |
| "New" badge | Not built. |
| Meal "got everything" checkbox | Stored on the meal plan entry as `shopped_at` (nullable timestamp), shared by the household, synced live like other meal plan changes. |
| Drag and drop | Kept. No visible drag handle: the whole item row is the drag source (click still toggles; a drag starts only after a small movement threshold). Drag within and across aisle cards, as today. |
| Presence bar | Kept, compact, in the page header next to the header buttons. |
| Picker tags | "In list" when an ingredient already matches an unticked list item (existing matching logic if any). "Pantry staple" only if a staples list already exists in the codebase; otherwise omitted. |
| Meals window | Today through the next 7 days (`useMealPlanDays(today, 7)`), live-synced; row sub-line "Wed 9", plus " · tonight" for today. |
| Breakpoint | Redesigned layout at >= 1024px (`DESKTOP_QUERY`, as MealPlanPage); below that the previous list renders unchanged as `PhoneLayout`. |
| Migration | Existing pattern: `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` in `main.py` lifespan (`data_migrations.py` only holds run-once markers). |
| Endpoint | `PUT /api/meal-plan/entries/{id}/shopped` body `{shopped: bool}`; returns the entry; no-op (no write, no broadcast) when already in that state; 404 for other households. |
| Undo | Remove / Clear done / Clear all use the existing HeroUI toast (bottom) with Undo, which re-adds the items (ticked ones are re-ticked). Clear all has no extra confirm. |
| Move to aisle | Disabled for ticked rows (reorder only applies to open items). |
| Keyboard | Pointer drag only on the row; Space/Enter toggles. Keyboard reorder is via Move to aisle. |
| Aisle menu | Right-click on the aisle header only. |

## Layout (desktop, from the design)

Header row: title **Shopping** (28px, 800), spacer, presence (compact), then two 42×42 icon
buttons: **Print** and **···** (menu: Clear done, Uncheck all, Clear all — destructive ones confirm
or offer Undo).

Two columns: main column (flex 1) and a 330px right rail.

**Main column**
1. **Add bar** — 50px white rounded field: orange + icon, input placeholder
   "Add an item — “2 lemons”, “oat milk”…", a green guessed-aisle chip ("✦ Produce") appears
   while typing (use `aisleKeywords.ts`), orange **Add** button. Enter adds. Item lands in the
   guessed aisle.
2. **Progress card** — "**6 of 20 in cart**", spacer, **Clear done** link; 6px progress bar.
3. **Aisle cards** in a 2-column masonry (`column-count: 2`, cards `break-inside: avoid`). Card
   header button: 26px progress ring (orange arc of done/total; when all done → solid green
   circle with white check), aisle name (17px bold), right label "3 of 5" (or green bold
   "All done"), chevron that rotates when collapsed. Clicking the header collapses/expands
   (persist per browser). Items: 22px round checkbox (unchecked = grey ring; checked = orange fill
   with ✓, text grey + line-through), text with the quantity in bold then the name. Last row in
   each card: "+ Add item" (opens inline input that adds to that aisle).
   Hovering an item row shows a subtle background; right-click or a ··· on hover opens the row
   menu.
4. **Undo toast** after Clear done / Remove: dark pill bottom-left of content, "✓ Cleared 6
   items" + **Undo**.

**Right rail**
1. **For this week’s meals** card — subtitle "Tick a dish when you’ve got everything for it."
   One row per planned dish from today through the end of the current week (decide in the plan;
   design shows ~6 rows across this and next days): 22px rounded-square checkbox (green ✓ when
   `shopped_at` set; row dims to 55% and the name gets line-through), 38px dish thumb, name,
   sub-line ("Wed 9", "Thu 10 · tonight"), **Add** button (bag icon) that opens the existing
   `AddToListPopover` anchored to the row (select all / none, per-ingredient checkboxes, "In list"
   tags, "To: <household> list", Cancel / Add N items). Quick meals / leftovers / takeaway entries
   without a recipe show without the Add button.
2. **Buy again** card — existing BuyAgainCard restyled: title, "What you buy most. Click to add."
   and wrapping 30px pill chips with an orange "+".

**Row context menu** (shared web context menu): header with item name + amount; Edit amount or
name; Move to aisle › (submenu of the 6 aisles, current one checked); Mark as in cart / Not in cart;
separator; Remove (red).

**Aisle header context menu**: Mark all as in cart, Uncheck all, Collapse/Expand, Clear done in
this aisle (whatever the existing API supports cheaply; keep it short).

**States**: loading skeleton; empty list → main column shows a centred card (64px tinted bag
icon, "Your list is empty", "Add what you need for this week’s meals, pick something you buy
often, or type it in above.") while the right rail stays; error with retry.

Phone widths keep today's layout (as with the other redesigned pages).

## Backend

- `meal_plan_entries.shopped_at` nullable timestamp (data migration via the existing
  `services/data_migrations.py` mechanism, no alembic). Exposed on the meal plan entry output.
- New endpoint (own file under `routes/meal_plan/`) to set/clear it, idempotent (repeat calls are
  no-ops), household-scoped like other meal plan writes, broadcast over the existing meal plan
  live channel. Mobile ignores the field.
- Tests for set/clear, idempotency, permission scope, and broadcast.

## Conventions

Follow root/web CLAUDE.md, general.md and typescript-react-guidelines.md: Tailwind + theme
tokens, light and dark, every clickable element has hover/focus states, repeated clicks are safe
(e.g. toggles are optimistic with server reconciliation; Add disables while in flight), all new
strings in en, pl, de, fr, es, it, pt.

## Tasks

- ☑ S1 Backend `shopped_at` + endpoint + tests
- ☑ S2 Shared types/API/hook for meals of the week incl. `shopped_at` toggle
- ☑ S3 Page layout: header, add bar with aisle guess, progress card
- ☑ S4 Aisle cards: rings, collapse, item rows, inline add, drag on whole row (no handle)
- ☑ S5 Row + aisle context menus, Undo toast
- ☑ S6 Right rail: meals card + AddToListPopover, Buy again restyle
- ☑ S7 Empty / loading / error states, dark mode pass, locales
- ◐ S8 Verify: tsc, tests done; browser check (light + dark) NOT done (Chrome extension unavailable)
